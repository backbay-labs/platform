import hashlib

from cyntra.trust.membrane.receipt import Artifacts, Run, RunReceipt, Universe, Verdict, World
from cyntra.trust.primitives.canonical_json import canonicalize as canonicalize_json


def test_run_receipt_hash_uses_sha256() -> None:
    receipt = RunReceipt(
        version="2.0.0",
        receipt_id="run-123",
        universe=Universe(id="cyntra-fab", name="Cyntra Fab"),
        world=World(id="realm-1", name="Realm One"),
        run=Run(
            id="run-123",
            timestamp="2024-01-01T00:00:00Z",
            git_sha="a" * 40,
            toolchain="fab",
        ),
        artifacts=Artifacts(
            manifest_hash="0x" + "b" * 64,
        ),
        verdict=Verdict(passed=True),
    )

    canonical = receipt.to_canonical()
    expected = "0x" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    assert receipt.hash() == expected


def test_ccj_v1_vector_b_numbers() -> None:
    inp = {"a": 1.0, "b": 0.0, "c": -0.0, "d": 1e21, "e": 1e20, "f": 1e-6, "g": 1e-7}
    assert canonicalize_json(inp) == (
        '{"a":1,"b":0,"c":0,"d":1e+21,"e":100000000000000000000,"f":0.000001,"g":1e-7}'
    )


def test_ccj_v1_vector_a_unicode_and_controls() -> None:
    u2028 = "\u2028"
    u2029 = "\u2029"
    inp = {"s": "é", "u2028": u2028, "u2029": u2029, "emoji": "😀", "nl": "\n", "tab": "\t"}
    assert canonicalize_json(inp) == (
        f'{{"emoji":"😀","nl":"\\n","s":"é","tab":"\\t","u2028":"{u2028}","u2029":"{u2029}"}}'
    )


def test_ccj_v1_vector_c_escape_shortcuts() -> None:
    inp = {"b": "\b", "f": "\f", "ctl": "\u000f", "quote": '"', "backslash": "\\"}
    assert canonicalize_json(inp) == (
        '{"b":"\\b","backslash":"\\\\","ctl":"\\u000f","f":"\\f","quote":"\\\""}'
    )


def test_ccj_v1_vector_d_numeric_string_keys() -> None:
    inp = {"2": "b", "10": "a", "a": 0}
    assert canonicalize_json(inp) == '{"10":"a","2":"b","a":0}'
