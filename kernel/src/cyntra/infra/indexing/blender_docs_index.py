from __future__ import annotations

import hashlib
import json
import math
import sqlite3
import time
from array import array
from contextlib import suppress
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

from cyntra.cognition.topics.embedding import hash_bow_embedding


def _utc_now_iso() -> str:
    return datetime.now(UTC).isoformat()


def _sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", errors="ignore")).hexdigest()


def _pack_vector(vec: list[float]) -> bytes:
    return array("f", [float(x) for x in vec]).tobytes()


def _unpack_vector(blob: bytes) -> list[float]:
    arr = array("f")
    arr.frombytes(blob)
    return list(arr)


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b, strict=False))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a <= 0 or norm_b <= 0:
        return 0.0
    return dot / (norm_a * norm_b)


def _normalize_space(text: str) -> str:
    return " ".join((text or "").strip().split())


def _clean_pilcrow(text: str) -> str:
    # Docs pages often add a pilcrow link (¶) next to headings.
    return (text or "").replace("¶", "").replace("Â¶", "").strip()


_SENTENCE_TRANSFORMERS_IMPORT_ERROR: Exception | None = None


class _SentenceTransformersEmbedder:
    def __init__(self, model_name: str):
        global _SENTENCE_TRANSFORMERS_IMPORT_ERROR
        try:
            from sentence_transformers import SentenceTransformer
        except Exception as e:  # pragma: no cover (depends on environment)
            _SENTENCE_TRANSFORMERS_IMPORT_ERROR = e
            raise
        self.model_name = model_name
        # nomic embed uses remote code.
        self.model = SentenceTransformer(model_name, trust_remote_code=True)

    def embed(self, text: str) -> list[float]:
        emb = self.model.encode([text], convert_to_numpy=True, normalize_embeddings=True)[0]
        return emb.tolist()

    def batch_embed(self, texts: list[str], *, batch_size: int = 32) -> list[list[float]]:
        emb = self.model.encode(
            texts,
            batch_size=batch_size,
            convert_to_numpy=True,
            normalize_embeddings=True,
        )
        return [e.tolist() for e in emb]


@dataclass(frozen=True)
class BlenderDocsIndexConfig:
    db_path: Path = Path(".cyntra/indexes/blender_docs.db")
    base_url: str = "https://docs.blender.org/manual/en/dev/"
    user_agent: str = "CyntraDocsIndexer/0.1 (+https://github.com/openai/codex)"
    request_timeout_s: float = 20.0
    request_sleep_s: float = 0.0

    # Index selection
    max_pages: int = 500
    include_prefixes: tuple[str, ...] = (
        "modeling/",
        "render/",
        "shading/",
        "animation/",
        "scene_layout/",
        "interface/",
        "editors/",
        "addons/",
        "files/",
    )
    exclude_prefixes: tuple[str, ...] = ()

    # Chunking
    chunk_chars: int = 1200
    chunk_overlap: int = 150

    # Embeddings
    embed_provider: str = "hash"  # hash | sentence_transformers
    embed_model: str = "nomic-ai/nomic-embed-text-v1.5"
    embed_dim: int = 256  # only used for hash provider

    # Search
    fts_candidate_k: int = 200


@dataclass(frozen=True)
class BlenderDocHit:
    chunk_id: str
    url: str
    title: str
    snippet: str
    score: float
    rank: int


def parse_sphinx_searchindex_js(text: str) -> dict[str, Any]:
    """
    Parse a Sphinx `searchindex.js` payload into a JSON dict.
    """
    marker = "Search.setIndex("
    start = text.find(marker)
    if start == -1:
        raise ValueError("Search.setIndex(...) not found")
    start = text.find("{", start)
    end = text.rfind("}")
    if start == -1 or end <= start:
        raise ValueError("Malformed searchindex.js payload")
    return json.loads(text[start : end + 1])


def extract_blender_manual_page(html: str) -> tuple[str, str]:
    """
    Extract (title, text) from a Blender manual HTML page (Sphinx).
    """
    try:
        from bs4 import BeautifulSoup, FeatureNotFound  # type: ignore[import-not-found]
    except Exception as exc:  # pragma: no cover
        raise RuntimeError(
            "beautifulsoup4 is required to parse Blender manual HTML; install `cyntra[indexing]` or `pip install beautifulsoup4 lxml`"
        ) from exc

    try:
        soup = BeautifulSoup(html, "lxml")
    except FeatureNotFound:  # pragma: no cover
        soup = BeautifulSoup(html, "html.parser")
    for tag in soup.select("script, style"):
        tag.decompose()

    title = ""
    h1 = soup.find("h1")
    if h1:
        title = _clean_pilcrow(h1.get_text(" ", strip=True))
    if not title:
        t = soup.find("title")
        if t:
            title = _clean_pilcrow(t.get_text(" ", strip=True))
    title = _normalize_space(title)

    # Main content heuristics for current Blender docs theme.
    main = (
        soup.select_one("div.content")
        or soup.select_one("article")
        or soup.select_one("main")
        or soup.select_one("div.document")
        or soup.select_one("div.wy-nav-content")
        or soup.select_one("div#content")
    )

    if main is None:
        text = _normalize_space(soup.get_text("\n", strip=True))
        return title, text

    # Remove navigation-ish sections.
    for tag in main.select("nav, header, footer, aside, form"):
        tag.decompose()
    for tag in main.select("a.headerlink"):
        tag.decompose()

    lines: list[str] = []
    skip = {
        "Back to top",
        "Edit this page",
    }
    for raw in main.stripped_strings:
        s = _normalize_space(_clean_pilcrow(str(raw)))
        if not s:
            continue
        if s in skip:
            continue
        # Drop common Sphinx footer boilerplate.
        low = s.lower()
        if low.startswith("copyright"):
            continue
        if low.startswith("built with"):
            continue
        if low.startswith("next"):
            # Navigation links at the bottom.
            continue
        if low.startswith("previous"):
            continue
        lines.append(s)

    # Deduplicate consecutive lines (TOC + repeated headers).
    deduped: list[str] = []
    prev = None
    for line in lines:
        if prev == line:
            continue
        deduped.append(line)
        prev = line

    text = "\n".join(deduped).strip()
    return title, text


def chunk_text(text: str, *, chunk_chars: int, overlap: int) -> list[str]:
    raw = (text or "").strip()
    if not raw:
        return []

    chunk_chars = max(200, int(chunk_chars))
    overlap = max(0, int(overlap))
    overlap = min(overlap, max(0, chunk_chars - 50))

    chunks: list[str] = []
    start = 0
    while start < len(raw):
        end = min(len(raw), start + chunk_chars)
        chunk = raw[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= len(raw):
            break
        start = max(0, end - overlap)
    return chunks


class BlenderDocsIndex:
    """
    Local Blender manual index with SQLite FTS + optional embeddings.

    Designed for:
    - building a local corpus from Blender's Sphinx manual
    - retrieving snippets for prompt injection + research metrics
    """

    def __init__(self, *, config: BlenderDocsIndexConfig | None = None):
        self.config = config or BlenderDocsIndexConfig()
        self.db_path = Path(self.config.db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._conn: sqlite3.Connection | None = None
        self._embedder = None
        self._init_db()

    def close(self) -> None:
        if self._conn is not None:
            self._conn.close()
            self._conn = None

    def _get_conn(self) -> sqlite3.Connection:
        if self._conn is None:
            self._conn = sqlite3.connect(self.db_path)
            self._conn.row_factory = sqlite3.Row
            self._conn.execute("PRAGMA journal_mode=WAL;")
            self._conn.execute("PRAGMA synchronous=NORMAL;")
        return self._conn

    def _init_db(self) -> None:
        conn = self._get_conn()
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS docs_pages (
                url TEXT PRIMARY KEY,
                docname TEXT NOT NULL,
                title TEXT NOT NULL,
                fetched_at TEXT NOT NULL,
                content_sha256 TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS docs_chunks (
                chunk_id TEXT PRIMARY KEY,
                url TEXT NOT NULL,
                docname TEXT NOT NULL,
                title TEXT NOT NULL,
                chunk_index INTEGER NOT NULL,
                text TEXT NOT NULL,
                text_sha256 TEXT NOT NULL,
                embed_model TEXT NOT NULL,
                embed_dim INTEGER NOT NULL,
                embedding BLOB
            );

            CREATE INDEX IF NOT EXISTS idx_docs_chunks_url ON docs_chunks(url);

            CREATE VIRTUAL TABLE IF NOT EXISTS docs_chunks_fts USING fts5(
                text,
                title,
                url,
                docname,
                content='docs_chunks',
                content_rowid='rowid'
            );

            CREATE TRIGGER IF NOT EXISTS docs_chunks_ai AFTER INSERT ON docs_chunks BEGIN
                INSERT INTO docs_chunks_fts(rowid, text, title, url, docname)
                VALUES (new.rowid, new.text, new.title, new.url, new.docname);
            END;

            CREATE TRIGGER IF NOT EXISTS docs_chunks_ad AFTER DELETE ON docs_chunks BEGIN
                INSERT INTO docs_chunks_fts(docs_chunks_fts, rowid, text, title, url, docname)
                VALUES ('delete', old.rowid, old.text, old.title, old.url, old.docname);
            END;

            CREATE TABLE IF NOT EXISTS docs_meta (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
        """)
        conn.commit()

    def _get_sentence_transformers_embedder(self, model_name: str) -> _SentenceTransformersEmbedder:
        if isinstance(self._embedder, _SentenceTransformersEmbedder) and self._embedder.model_name == model_name:
            return self._embedder
        self._embedder = _SentenceTransformersEmbedder(model_name)
        return self._embedder

    def _embed(self, text: str) -> tuple[str, int, list[float]]:
        provider = (self.config.embed_provider or "hash").strip().lower()
        if provider == "hash":
            vec = hash_bow_embedding(text, dim=int(self.config.embed_dim))
            return f"hash_bow_v1:{int(self.config.embed_dim)}", int(self.config.embed_dim), vec

        if provider in ("sentence_transformers", "st"):
            embedder = self._get_sentence_transformers_embedder(self.config.embed_model)
            vec = embedder.embed(text)
            return f"sentence_transformers:{embedder.model_name}", len(vec), vec

        raise ValueError(f"Unknown embed_provider: {self.config.embed_provider}")

    def _batch_embed(self, texts: list[str]) -> tuple[str, int, list[list[float]]]:
        provider = (self.config.embed_provider or "hash").strip().lower()
        if provider == "hash":
            dim = int(self.config.embed_dim)
            return f"hash_bow_v1:{dim}", dim, [hash_bow_embedding(t, dim=dim) for t in texts]

        if provider in ("sentence_transformers", "st"):
            embedder = self._get_sentence_transformers_embedder(self.config.embed_model)
            vecs = embedder.batch_embed(texts)
            dim = len(vecs[0]) if vecs else 0
            return f"sentence_transformers:{embedder.model_name}", dim, vecs

        raise ValueError(f"Unknown embed_provider: {self.config.embed_provider}")

    def _requests_session(self) -> Any:
        try:
            import requests  # type: ignore[import-not-found]
        except Exception as exc:  # pragma: no cover
            raise RuntimeError(
                "requests is required to build the Blender docs index; install `cyntra[indexing]` or `pip install requests`"
            ) from exc

        s = requests.Session()
        s.headers.update({"User-Agent": self.config.user_agent})
        return s

    def _get_index_embedding_spec(self) -> tuple[str, int] | None:
        conn = self._get_conn()
        row = conn.execute(
            """
            SELECT embed_model, embed_dim
            FROM docs_chunks
            WHERE embedding IS NOT NULL
            LIMIT 1
            """
        ).fetchone()
        if row is None:
            return None
        embed_model = str(row["embed_model"] or "").strip()
        if not embed_model:
            return None
        embed_dim = int(row["embed_dim"] or 0)
        return embed_model, embed_dim

    def _embed_with_spec(self, text: str, *, embed_model: str, embed_dim: int) -> list[float] | None:
        model = (embed_model or "").strip()
        if model.startswith("hash_bow_v1:"):
            suffix = model.split(":", 1)[1].strip() if ":" in model else ""
            dim = int(suffix) if suffix.isdigit() else int(embed_dim or self.config.embed_dim)
            return hash_bow_embedding(text, dim=dim)

        if model.startswith("sentence_transformers:"):
            model_name = model.split(":", 1)[1].strip() if ":" in model else ""
            model_name = model_name or self.config.embed_model
            try:
                embedder = self._get_sentence_transformers_embedder(model_name)
            except Exception:  # pragma: no cover (depends on environment)
                return None
            return embedder.embed(text)

        # Unknown embedding model; fall back to hash for safety.
        dim = int(embed_dim or self.config.embed_dim)
        return hash_bow_embedding(text, dim=dim)

    def _load_docnames(self) -> list[tuple[str, str]]:
        """
        Return list of (docname, title) pairs.
        """
        base = self.config.base_url.rstrip("/") + "/"
        url = urljoin(base, "searchindex.js")
        sess = self._requests_session()
        resp = sess.get(url, timeout=float(self.config.request_timeout_s))
        resp.raise_for_status()
        index = parse_sphinx_searchindex_js(resp.text)
        docnames = index.get("docnames")
        titles = index.get("titles")
        if not isinstance(docnames, list) or not isinstance(titles, list):
            raise ValueError("Unexpected searchindex.js schema")
        pairs: list[tuple[str, str]] = []
        for d, t in zip(docnames, titles, strict=False):
            if not isinstance(d, str) or not isinstance(t, str):
                continue
            pairs.append((d, _normalize_space(_clean_pilcrow(t))))
        return pairs

    def _should_include(self, docname: str) -> bool:
        dn = docname.strip().lstrip("/")
        if not dn or dn.startswith("_"):
            return False

        if self.config.exclude_prefixes:
            for p in self.config.exclude_prefixes:
                if dn.startswith(p):
                    return False

        if not self.config.include_prefixes:
            return True

        return any(dn.startswith(p) for p in self.config.include_prefixes)

    def build(self, *, refresh_existing: bool = False) -> dict[str, Any]:
        """
        Build (or incrementally update) the local Blender docs index.
        """
        start = time.time()
        base = self.config.base_url.rstrip("/") + "/"

        pairs = [(d, t) for d, t in self._load_docnames() if self._should_include(d)]
        if self.config.max_pages > 0:
            pairs = pairs[: int(self.config.max_pages)]

        sess = self._requests_session()
        conn = self._get_conn()

        pages_indexed = 0
        pages_skipped = 0
        chunks_indexed = 0
        errors: list[str] = []

        for docname, title_hint in pairs:
            url = urljoin(base, f"{docname}.html")

            existing = conn.execute(
                "SELECT content_sha256 FROM docs_pages WHERE url = ?",
                (url,),
            ).fetchone()
            if existing is not None and not refresh_existing:
                pages_skipped += 1
                continue

            try:
                resp = sess.get(url, timeout=float(self.config.request_timeout_s))
                if resp.status_code != 200:
                    errors.append(f"{url} status={resp.status_code}")
                    continue
                # Blender docs HTML often omits charset in the response header, so `requests`
                # defaults to ISO-8859-1 even though the content is UTF-8.
                try:
                    if (resp.encoding or "").lower() == "iso-8859-1":
                        resp.encoding = resp.apparent_encoding or "utf-8"
                except Exception:
                    pass

                title, text = extract_blender_manual_page(resp.text)
                if not title:
                    title = title_hint or docname
                if not text:
                    errors.append(f"{url} empty_content")
                    continue
                content_sha = _sha256_text(text)

                if existing is not None and existing["content_sha256"] == content_sha:
                    pages_skipped += 1
                    continue

                # Replace page + chunks.
                conn.execute("DELETE FROM docs_chunks WHERE url = ?", (url,))
                conn.execute(
                    """
                    INSERT OR REPLACE INTO docs_pages (url, docname, title, fetched_at, content_sha256)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (url, docname, title, _utc_now_iso(), content_sha),
                )

                chunks = chunk_text(
                    text,
                    chunk_chars=int(self.config.chunk_chars),
                    overlap=int(self.config.chunk_overlap),
                )

                # Embed in batches for efficiency.
                embed_model, embed_dim, embeddings = self._batch_embed(chunks)

                page_chunks_indexed = 0
                for idx, chunk in enumerate(chunks):
                    chunk_seed = f"{docname}:{idx}:{_sha256_text(chunk)}"
                    chunk_id = f"bd_{hashlib.sha256(chunk_seed.encode()).hexdigest()[:16]}"
                    conn.execute(
                        """
                        INSERT OR REPLACE INTO docs_chunks
                          (chunk_id, url, docname, title, chunk_index, text, text_sha256, embed_model, embed_dim, embedding)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            chunk_id,
                            url,
                            docname,
                            title,
                            int(idx),
                            chunk,
                            _sha256_text(chunk),
                            embed_model,
                            int(embed_dim),
                            _pack_vector(embeddings[idx]),
                        ),
                    )
                    page_chunks_indexed += 1
                conn.commit()
                pages_indexed += 1
                chunks_indexed += page_chunks_indexed

                if self.config.request_sleep_s > 0:
                    time.sleep(float(self.config.request_sleep_s))
            except Exception as e:
                with suppress(Exception):
                    conn.rollback()
                errors.append(f"{url} error={type(e).__name__}:{e}")

        conn.execute(
            """
            INSERT OR REPLACE INTO docs_meta (key, value, updated_at)
            VALUES (?, ?, ?)
            """,
            (
                "last_build",
                json.dumps(
                    {
                        "base_url": base,
                        "embed_provider": self.config.embed_provider,
                        "embed_model": self.config.embed_model,
                        "embed_dim": self.config.embed_dim,
                        "pages_indexed": pages_indexed,
                        "chunks_indexed": chunks_indexed,
                        "errors": len(errors),
                    },
                    sort_keys=True,
                ),
                _utc_now_iso(),
            ),
        )
        conn.commit()

        return {
            "success": True,
            "db_path": str(self.db_path),
            "base_url": base,
            "pages_target": len(pairs),
            "pages_indexed": pages_indexed,
            "pages_skipped": pages_skipped,
            "chunks_indexed": chunks_indexed,
            "errors": errors[:50],
            "duration_s": round(time.time() - start, 2),
        }

    def _fts_candidates(self, query: str, *, k: int) -> list[sqlite3.Row]:
        conn = self._get_conn()
        try:
            rows = conn.execute(
                """
                SELECT c.*, bm25(docs_chunks_fts) AS bm25_score
                FROM docs_chunks_fts
                JOIN docs_chunks c ON docs_chunks_fts.rowid = c.rowid
                WHERE docs_chunks_fts MATCH ?
                ORDER BY bm25_score
                LIMIT ?
                """,
                (query, int(k)),
            ).fetchall()
            return rows
        except sqlite3.OperationalError:
            # FTS query parse error; fall back to raw substring scan.
            safe = query.replace('"', " ").replace("'", " ")
            rows = conn.execute(
                """
                SELECT *, 0.0 AS bm25_score
                FROM docs_chunks
                WHERE text LIKE ?
                LIMIT ?
                """,
                (f"%{safe}%", int(k)),
            ).fetchall()
            return rows

    def search(self, query: str, *, top_k: int = 8, use_embeddings: bool = True) -> list[BlenderDocHit]:
        q = _normalize_space(query)
        if not q:
            return []

        candidates = self._fts_candidates(q, k=int(self.config.fts_candidate_k))
        if not candidates:
            return []

        scored: list[tuple[float, sqlite3.Row]] = []
        if use_embeddings:
            spec = self._get_index_embedding_spec()
            if spec is None:
                use_embeddings = False
            else:
                embed_model, embed_dim = spec
                q_emb = self._embed_with_spec(q, embed_model=embed_model, embed_dim=embed_dim)
                if q_emb is None:
                    use_embeddings = False

        if use_embeddings:
            for row in candidates:
                blob = row["embedding"]
                if blob is None:
                    scored.append((0.0, row))
                    continue
                try:
                    emb = _unpack_vector(blob)
                except Exception:
                    scored.append((0.0, row))
                    continue
                sim = _cosine_similarity(q_emb, emb)
                scored.append((float(sim), row))
            scored.sort(key=lambda t: t[0], reverse=True)
        else:
            # Use FTS ranking only (bm25_score ascending, so invert).
            for row in candidates:
                bm = float(row["bm25_score"]) if row["bm25_score"] is not None else 0.0
                score = 1.0 / (1.0 + max(0.0, bm))
                scored.append((score, row))
            scored.sort(key=lambda t: t[0], reverse=True)

        hits: list[BlenderDocHit] = []
        for rank, (score, row) in enumerate(scored[: int(top_k)], start=1):
            text = str(row["text"] or "")
            snippet = text[:300].replace("\n", " ").strip()
            hits.append(
                BlenderDocHit(
                    chunk_id=str(row["chunk_id"]),
                    url=str(row["url"]),
                    title=str(row["title"]),
                    snippet=snippet,
                    score=float(score),
                    rank=rank,
                )
            )
        return hits

    def format_hits_markdown(self, hits: list[BlenderDocHit], *, max_chars: int = 1800) -> str:
        if not hits:
            return ""
        parts: list[str] = []
        parts.append("## Blender Docs (Local Index)")
        for hit in hits:
            parts.append(f"- {hit.title} ({hit.url})")
            parts.append(f"  - score: {hit.score:.3f}")
            parts.append(f"  - snippet: {hit.snippet}")
        out = "\n".join(parts)
        if max_chars > 0 and len(out) > max_chars:
            return out[: max_chars - 1].rstrip() + "…"
        return out
