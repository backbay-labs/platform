# Aegis Net + Agentic Fabs (Drafts)

- Investor/manifesto draft: `whitepaper.md`
- Academic-style draft: `paper.md`
- BibTeX refs (optional): `references.bib`
- Swarm reviewer tool (OpenAI Agents SDK): `archive/whitepaper-swarm/README.md` (archived)
- Repo-grounded specs referenced throughout:
  - `docs/architecture/cyntra_architecture_as_is.md`
  - `docs/architecture/execution-everywhere.md`
  - `docs/specs/cyntra-aegis-trust-infrastructure.md`
  - `docs/specs/fab_spec_summary.md`

## Optional export

If you have `pandoc` installed:

```bash
pandoc paper.md -o paper.pdf
pandoc whitepaper.md -o whitepaper.pdf
```

With citations and “research paper” formatting (if you have a TeX engine installed):

```bash
pandoc whitepaper.md -o whitepaper.pdf --toc --citeproc --bibliography references.bib
```

If you want a LaTeX/ACM/IEEE template version, convert `paper.md` into the venue’s `.tex` format and use `references.bib`.
