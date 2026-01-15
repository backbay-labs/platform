import hashlib
from array import array

import pytest

from cyntra.infra.indexing.blender_docs_index import (
    BlenderDocsIndex,
    BlenderDocsIndexConfig,
    extract_blender_manual_page,
    parse_sphinx_searchindex_js,
)
from cyntra.cognition.topics.embedding import hash_bow_embedding


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", errors="ignore")).hexdigest()


def _pack(vec: list[float]) -> bytes:
    return array("f", [float(x) for x in vec]).tobytes()


def test_parse_sphinx_searchindex_js_minimal_payload():
    payload = 'Search.setIndex({"docnames": ["a/b"], "titles": ["Hello"]});'
    parsed = parse_sphinx_searchindex_js(payload)
    assert parsed["docnames"] == ["a/b"]
    assert parsed["titles"] == ["Hello"]


def test_extract_blender_manual_page_strips_boilerplate():
    pytest.importorskip("bs4", reason="beautifulsoup4 not installed")

    html = """
    <html>
      <head><title>Fallback Title</title></head>
      <body>
        <div class="content">
          <h1>Modeling ¶</h1>
          <p>Hello world</p>
          <p>Back to top</p>
          <p>Edit this page</p>
          <footer>Copyright 2026</footer>
        </div>
      </body>
    </html>
    """
    title, text = extract_blender_manual_page(html)
    assert title == "Modeling"
    assert "Hello world" in text
    assert "Back to top" not in text
    assert "Edit this page" not in text


def test_index_search_fts_and_hash_embeddings(tmp_path):
    cfg = BlenderDocsIndexConfig(db_path=tmp_path / "blender_docs.db")
    idx = BlenderDocsIndex(config=cfg)
    try:
        conn = idx._get_conn()

        chunk1_text = "Export glTF (.glb) from Blender: File > Export > glTF 2.0; apply transforms."
        chunk2_text = "Export settings: glTF vs FBX export options; consider animation baking and axis conversion."

        for chunk_id, docname, title, text in [
            ("chunk1", "files/import_export/gltf", "glTF Export", chunk1_text),
            ("chunk2", "files/import_export/fbx", "Export Options", chunk2_text),
        ]:
            emb = hash_bow_embedding(text, dim=64)
            conn.execute(
                """
                INSERT INTO docs_chunks
                  (chunk_id, url, docname, title, chunk_index, text, text_sha256, embed_model, embed_dim, embedding)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    chunk_id,
                    f"https://docs.blender.org/manual/en/dev/{docname}.html",
                    docname,
                    title,
                    0,
                    text,
                    _sha256(text),
                    "hash_bow_v1:64",
                    64,
                    _pack(emb),
                ),
            )
        conn.commit()

        hits = idx.search("export glb gltf", top_k=2, use_embeddings=True)
        assert [h.chunk_id for h in hits][:1] == ["chunk1"]

        hits_fts = idx.search("export glb gltf", top_k=2, use_embeddings=False)
        assert hits_fts
    finally:
        idx.close()

