#!/usr/bin/env python3
"""Check partners.json before it goes live.

    python3 check.py

Standard library only. Runs on every pull request; the page reads partners.json directly,
so there is nothing to build.
"""
import json
import re
import sys
from pathlib import Path

FILE = Path(__file__).resolve().parent / "partners.json"

KINDS = ["SI", "Dev studio"]
REGIONS = ["APAC", "Americas", "Europe", "MENA", "Global", "Not recorded"]
SEGMENTS = ["Institutional", "DeFi & retail", "Infrastructure & nodes", "Developer education"]
TIERS = ["Core", "Active", "Early", "Pipeline"]
STAGES = ["Local / Designed", "Building", "Testnet", "Delivered demo / POC", "Live / Mainnet"]
CONFIDENTIAL = ["Exploratory", "Evaluating scope"]
TEXT = ["typeDetail", "regionDetail", "segmentBasis", "roles", "firstActivity", "internalStart",
        "strengths", "credibility", "openQuestions"]
FLAGS = ["programMember", "damlCertified"]
LISTS = ["segments", "demos", "sources", "projects"]
KEYS = {"name", "kind", "region", "tier", "status", *TEXT, *FLAGS, *LISTS}
PROJECT_KEYS = {"name", "stage", "timeline", "description", "notes", "check"}


def check(i, o):
    problems = []
    label = o.get("name") if isinstance(o, dict) and isinstance(o.get("name"), str) and o["name"].strip() else f"entry {i}"
    say = lambda msg: problems.append(f"{label}: {msg}")
    if not isinstance(o, dict):
        return [f"entry {i}: must be an object {{ ... }}"]

    for k in sorted(set(o) - KEYS):
        say(f"unknown field '{k}' (copy the fields from another entry)")
    for k in ("name", "status"):
        if not isinstance(o.get(k), str) or not o[k].strip():
            say(f"'{k}' is required")
    for k, allowed in (("kind", KINDS), ("region", REGIONS), ("tier", TIERS)):
        if o.get(k) not in allowed:
            say(f"'{k}' is '{o.get(k)}'; must be one of: {', '.join(allowed)}")
    for k in TEXT:
        if k in o and not isinstance(o[k], str):
            say(f"'{k}' must be text in quotes")
    for k in FLAGS:
        if k in o and not isinstance(o[k], bool):
            say(f"'{k}' must be true or false, without quotes")

    segs = o.get("segments", [])
    if not isinstance(segs, list) or any(s not in SEGMENTS for s in segs):
        say(f"'segments' must be a list using only: {', '.join(SEGMENTS)} (or [])")
    elif segs and not str(o.get("segmentBasis", "")).strip():
        say("'segmentBasis' is required when 'segments' is filled in")

    ist = o.get("internalStart", "")
    if ist and not re.fullmatch(r"\d{4}-\d{2}(-\d{2})?", str(ist)):
        say("'internalStart' must look like 2026-03 or 2026-03-15 (or \"\")")

    demos = o.get("demos", [])
    if not isinstance(demos, list) or any(not isinstance(d, str) or not d.strip() for d in demos):
        say("'demos' must be a list of short descriptions, e.g. [\"Order book infrastructure\"]")
    srcs = o.get("sources", [])
    if not isinstance(srcs, list) or any(not str(u).startswith("https://") for u in srcs):
        say("'sources' must be a list of https:// links (or [])")

    projects = o.get("projects", [])
    if not isinstance(projects, list):
        say("'projects' must be a list (or [])")
        return problems
    for n, p in enumerate(projects, 1):
        if not isinstance(p, dict):
            say(f"project {n} must be an object {{ ... }}")
            continue
        pl = f"project '{p.get('name') or n}'"
        if not str(p.get("name", "")).strip():
            say(f"project {n} needs a 'name'")
        if p.get("stage") in CONFIDENTIAL:
            say(f"{pl} is at '{p['stage']}'. Deals in talks or scoping are confidential and are not "
                f"tracked here; remove it and add it once it is being built")
        elif p.get("stage") not in STAGES:
            say(f"{pl} has stage '{p.get('stage')}'; must be one of: {', '.join(STAGES)}")
        for k in sorted(set(p) - PROJECT_KEYS):
            say(f"{pl} has unknown field '{k}'")
    return problems


def main():
    try:
        data = json.loads(FILE.read_text(encoding="utf-8"))
    except FileNotFoundError:
        sys.exit("partners.json is missing")
    except json.JSONDecodeError as e:
        sys.exit(f"partners.json is not valid JSON (line {e.lineno}, column {e.colno}: {e.msg}).\n"
                 "Usually a missing or extra comma between entries, or a missing quote.")
    if not isinstance(data, list):
        sys.exit("partners.json must be a list: [ {...}, {...} ]")

    problems, seen = [], {}
    for i, o in enumerate(data, 1):
        problems += check(i, o)
        if isinstance(o, dict) and isinstance(o.get("name"), str):
            key = o["name"].strip().lower()
            if key in seen:
                problems.append(f"{o['name']}: listed twice (entries {seen[key]} and {i})")
            seen[key] = i

    if problems:
        print(f"{len(problems)} problem(s) to fix in partners.json:\n")
        print("\n".join(f"  - {p}" for p in problems))
        sys.exit(1)
    print(f"partners.json looks good: {len(data)} partners, "
          f"{sum(len(o.get('projects', [])) for o in data)} projects.")


if __name__ == "__main__":
    main()