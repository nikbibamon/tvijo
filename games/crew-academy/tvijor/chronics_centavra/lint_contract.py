#!/usr/bin/env python3
"""Linter for the Chronis chapter contract (chronis.chapter/2).

Usage:
    python3 lint_contract.py chapter1.contract.json chapter2.contract.json
    python3 lint_contract.py --selftest

Rules R1-R11 are described in ENRICHMENT_20261129_ds41f.md, section 6.
This checker uses the Python standard library.
"""
from __future__ import annotations

import copy
import json
import sys
from pathlib import Path

SCHEMA = "chronis.chapter/2"
UI_PREFIXES = ("ui:", "notebook:")
VALID_FACETS = {"sound", "place", "form", "side", "height", "date", "time", "person"}


def lint(doc: dict, previous_clues: dict[str, dict] | None = None) -> list[str]:
    violations: list[str] = []

    def add(code: str, message: str) -> None:
        violations.append(f"{code}: {message}")

    if doc.get("schema") != SCHEMA:
        add("R1_SCHEMA", f"expected {SCHEMA!r}, got {doc.get('schema')!r}")
        return violations

    beats = doc.get("beats")
    if not isinstance(beats, list) or not beats:
        add("R2_BEATS", "chapter has no beats")
        return violations
    main_beats = [beat for beat in beats if beat.get("optional") is not True]

    budgets = doc.get("budgets") or {}
    anchor_set = set(doc.get("anchorSet") or [])
    final_clues = set(doc.get("finalClues") or [])

    ids = [b.get("id") for b in beats]
    if any(not bid for bid in ids):
        add("R2_BEATS", "beat without id")
    duplicates = sorted({i for i in ids if i and ids.count(i) > 1})
    if duplicates:
        add("R2_BEATS", f"duplicate beat ids: {duplicates}")
    index = {bid: i for i, bid in enumerate(ids)}

    previous_clues = previous_clues or {}
    imports = set(doc.get("imports") or [])
    for cid in sorted(imports - previous_clues.keys()):
        add("R6_IMPORT", f"imported clue {cid!r} must appear in an earlier chapter")
    clues = {cid: previous_clues[cid] for cid in imports if cid in previous_clues}
    local_clues: set[str] = set()
    used: set[str] = set()
    anchors_used: set[str] = set()
    new_mechanics = 0

    for i, beat in enumerate(beats):
        bid = beat.get("id")
        if "optional" in beat and not isinstance(beat["optional"], bool):
            add("R10_FLOW", f"{bid}: optional must be a boolean")
        if beat.get("optional") is True and (not beat.get("requires") or "next" in beat):
            add("R10_FLOW", f"{bid}: optional beat needs a clue gate and no main route link")

        for field in ("goal", "delta", "readAloud"):
            if not str(beat.get(field) or "").strip():
                add("R3_BEAT", f"{bid}: missing {field}")
        hints = beat.get("hints") or []
        if not 1 <= len(hints) <= 3:
            add("R3_HINTS", f"{bid}: {len(hints)} hints, expected 1..3")
        read_limit = int(budgets.get("readAloudChars") or 240)
        if len(str(beat.get("readAloud") or "")) > read_limit:
            add("R3_READ", f"{bid}: readAloud over {read_limit} chars")
        word_limit = int(budgets.get("wordsPerCard") or 35)
        for card in [beat.get("goal"), beat.get("intro"), *hints]:
            if card and len(card.split()) > word_limit:
                add("R3_CARD", f"{bid}: card over {word_limit} words")

        anchor = beat.get("anchor") or "none"
        if anchor != "none":
            if anchor not in anchor_set:
                add("R7_ANCHOR", f"{bid}: undeclared anchor {anchor!r}")
            anchors_used.add(anchor)

        if beat.get("newMechanic"):
            new_mechanics += 1

        for clue in beat.get("clues") or []:
            cid = clue.get("id")
            if not cid:
                add("R4_CLUE", f"{bid}: clue without id")
                continue
            if cid in clues or cid in previous_clues:
                add("R4_CLUE", f"{bid}: duplicate clue {cid!r}")
            clues[cid] = clue
            local_clues.add(cid)
            if clue.get("facet") not in VALID_FACETS:
                add("R4_FACET", f"{cid}: unknown facet {clue.get('facet')!r}")
            if not str(clue.get("proves") or "").strip():
                add("R4_CLUE", f"{cid}: missing proves")
            first = clue.get("firstAppearance") or {}
            obj = str(first.get("object") or "")
            if obj.startswith(UI_PREFIXES):
                add("R5_UI_FIRST", f"{cid}: first appearance in UI object {obj!r}")
            fbeat = first.get("beat")
            if fbeat not in index:
                add("R5_FIRST", f"{cid}: first appearance beat {fbeat!r} does not exist")
            elif index[fbeat] > i:
                add("R5_FIRST", f"{cid}: first appearance after its own beat")

        for req in beat.get("requires") or []:
            if req not in clues:
                add("R6_REQUIRES", f"{bid}: requires unknown clue {req!r}")
                continue
            used.add(req)
            fbeat = (clues[req].get("firstAppearance") or {}).get("beat")
            if req in local_clues and fbeat in index and index[fbeat] >= i:
                add("R6_REQUIRES", f"{bid}: requires {req!r} before it appears")

        obj = (beat.get("action") or {}).get("object")
        if obj in clues:
            used.add(obj)

        deduction = beat.get("deduction")
        steps = beat.get("steps")
        if steps is not None:
            if not steps or not beat.get("art") or not beat.get("intro"):
                add("R3_STEP", f"{bid}: playable beat needs steps, art and a short opening line")
            for step in steps:
                if step.get("item") and step["item"] not in beat.get("requires", []):
                    add("R6_STEP", f"{bid}: step item {step['item']!r} must be required")
                point = step.get("point")
                if not step.get("label") or len(point or []) != 2 or any(not 0 <= n <= 100 for n in point):
                    add("R3_STEP", f"{bid}: missing action label or invalid hotspot")
                if step.get("type") == "deduction" and not deduction:
                    add("R9_SLOTS", f"{bid}: missing deduction data")
                if step.get("type") == "stamp":
                    rotation = step.get("quarterTurn")
                    rotation = rotation if isinstance(rotation, dict) else {}
                    start = rotation.get("start")
                    misses = rotation.get("misses")
                    has_feedback = isinstance(misses, dict) and all(
                        isinstance(misses.get(str(angle)), str) and misses[str(angle)].strip()
                        for angle in (1, 2, 3)
                    )
                    if type(start) is not int or start not in (1, 2, 3) or not has_feedback:
                        add("R9_ROTATION", f"{bid}: stamp needs a starting quarter-turn and feedback for each mismatch")
                if step.get("choices") and not any(c.get("correct") for c in step["choices"]):
                    add("R9_CORRECT", f"{bid}: every choice step needs a working option")
                for option in step.get("choices") or []:
                    if not option.get("correct") and not option.get("feedback"):
                        add("R9_FEEDBACK", f"{bid}: option {option.get('id')!r} needs feedback")

        if deduction:
            slots = deduction.get("slots")
            requires = beat.get("requires") or []
            if slots != len(requires):
                add("R9_SLOTS", f"{bid}: {slots} slots for {len(requires)} cards")
            options = deduction.get("options") or []
            if not 2 <= len(options) <= 4:
                add("R9_OPTIONS", f"{bid}: {len(options)} options, expected 2..4")
            correct = [o for o in options if o.get("correct")]
            if len(correct) != 1:
                add("R9_CORRECT", f"{bid}: {len(correct)} correct options, expected 1")
            facets = {clues[r].get("facet") for r in requires if r in clues}
            for option in options:
                if not option.get("correct") and option.get("teaches") not in facets:
                    add(
                        "R9_TEACHES",
                        f"{bid}: wrong option {option.get('id')!r} teaches nothing required",
                    )

    for cid in sorted(local_clues):
        if cid not in used and cid not in final_clues:
            add("R4_ORPHAN", f"clue {cid!r} is never used")

    if len(anchors_used) < 3:
        add("R8_ANCHORS", f"only {len(anchors_used)} anchors used, expected >= 3")

    if not main_beats:
        add("R10_FLOW", "chapter needs a main route")
        return violations
    by_id = {b.get("id"): b for b in main_beats}
    current = main_beats[0].get("id")
    seen: list[str] = []
    while current and current != "chapter_end":
        if current in seen:
            add("R10_FLOW", f"cycle at {current!r}")
            break
        seen.append(current)
        current = (by_id.get(current) or {}).get("next")
        if current is None:
            add("R10_FLOW", f"{seen[-1]}: next is missing")
            break
        if current != "chapter_end" and current not in by_id:
            add("R10_FLOW", f"{seen[-1]}: next points to unknown beat {current!r}")
            break
    if main_beats[-1].get("next") != "chapter_end":
        add("R10_FLOW", f"last beat {main_beats[-1].get('id')!r} does not end the chapter")
    missing = [bid for bid in by_id if bid not in seen]
    if missing:
        add("R10_FLOW", f"unreachable beats: {missing}")

    if len(beats) > int(budgets.get("beats") or len(beats)):
        add("R11_BEATS", f"{len(beats)} beats over budget {budgets.get('beats')}")
    if new_mechanics > int(budgets.get("newMechanics") or 1):
        add("R11_NEW_MECH", f"{new_mechanics} new mechanics over budget")

    return violations


def selftest(example: Path) -> int:
    doc = json.loads(example.read_text(encoding="utf-8"))
    clean = lint(doc)
    if clean:
        print("selftest: example is not clean")
        for item in clean:
            print(" ", item)
        return 1

    cases: list[tuple[str, dict]] = []

    mutated = copy.deepcopy(doc)
    mutated["beats"][1]["hints"].append("четвёртая подсказка")
    cases.append(("R3_HINTS", mutated))

    mutated = copy.deepcopy(doc)
    mutated["beats"][6]["requires"].append("ghost_clue")
    cases.append(("R6_REQUIRES", mutated))

    mutated = copy.deepcopy(doc)
    mutated["beats"][2]["clues"][0]["firstAppearance"]["object"] = "ui:notebook"
    cases.append(("R5_UI_FIRST", mutated))

    mutated = copy.deepcopy(doc)
    mutated["beats"][7]["clues"].append(
        {
            "id": "orphan_clue",
            "facet": "form",
            "firstAppearance": {"beat": "b8_table", "object": "watch_dial"},
            "proves": "никогда не используется",
        }
    )
    cases.append(("R4_ORPHAN", mutated))

    mutated = copy.deepcopy(doc)
    mutated["beats"][4]["newMechanic"] = "extra_gadget"
    cases.append(("R11_NEW_MECH", mutated))

    mutated = copy.deepcopy(doc)
    mutated["imports"] = ["lost_clue"]
    cases.append(("R6_IMPORT", mutated))

    missed = 0
    for code, mutated in cases:
        caught = any(item.startswith(code) for item in lint(mutated))
        print(f"selftest {code}: {'caught' if caught else 'MISSED'}")
        missed += 0 if caught else 1
    print(f"selftest: {len(cases) - missed}/{len(cases)} violations caught")
    return 0 if missed == 0 else 1


def main(argv: list[str]) -> int:
    if len(argv) < 2:
        print(__doc__)
        return 2
    if argv[1] == "--selftest":
        return selftest(Path(__file__).with_name("chapter1.contract.example.json"))

    previous_clues: dict[str, dict] = {}
    for name in argv[1:]:
        doc = json.loads(Path(name).read_text(encoding="utf-8"))
        if not isinstance(doc, dict):
            print("FAIL: chapter root must be an object")
            return 1
        violations = lint(doc, previous_clues)
        beats = doc.get("beats") or []
        anchors = sorted({b.get("anchor") for b in beats if b.get("anchor") not in (None, "none")})
        clues = {clue["id"]: clue for beat in beats for clue in beat.get("clues", [])}
        if violations:
            print(f"FAIL {doc.get('schema')} {doc.get('chapterId')}: {len(violations)} violation(s)")
            for item in violations:
                print(" ", item)
            return 1
        previous_clues.update(clues)
        print(
            f"PASS {doc.get('schema')} {doc.get('chapterId')} | beats={len(beats)} "
            f"clues={len(clues)} anchors={','.join(anchors)} | violations=0"
        )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
