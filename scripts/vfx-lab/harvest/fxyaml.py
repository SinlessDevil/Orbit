"""Reads Unity text assets (prefabs, scenes) and describes the particle effects inside. Read only."""
import hashlib
import re

DOC = re.compile(r"^--- !u!(\d+) &(-?\d+)( stripped)?[ \t]*\r?$", re.MULTILINE)
REF = re.compile(r"guid:\s*([0-9a-f]{32})")
NUMBER = re.compile(r"^-?\d+(\.\d+)?([eE][-+]?\d+)?$")
NAME = re.compile(r"^  m_Name:[ \t]*(.*?)\r?$", re.MULTILINE)

# The look of a system in fields every Unity version writes: COARSE tells reworked
# effects from resaved ones, STRICT adds colors over life and which modules are on.
COARSE = {"lengthInSec", "looping", "startLifetime", "startSpeed", "startSize", "startColor", "startRotation",
          "gravityModifier", "maxNumParticles", "rateOverTime", "rateOverDistance", "m_Bursts", "type", "angle", "radius"}
LEAVES = {"scalar", "minScalar", "time", "minColor", "maxColor"}
GRADIENT = re.compile(r"^(key[0-7]|[ca]time[0-7])$")
# Things that make an object more than an effect: meshes, sprites, bodies, UI graphics.
FOREIGN = {23, 33, 50, 54, 64, 65, 82, 102, 111, 135, 136, 137, 143, 195, 212, 222, 223}
CONTAINER = re.compile(r"^(all ?)?(vfx|fx|effects?|particles?|particle ?systems?|pool|container|root|canvas|ui|environment|"
                       r"level|world|scene|map|game ?object)s?( ?\(\d+\))?$", re.IGNORECASE)
FX_PROPERTY = re.compile(r"^(\w+Module\.|lengthInSec|looping|simulationSpeed|startDelay|m_Materials)")


def norm(value):
    value = value.strip()
    if NUMBER.match(value):
        return f"{float(value):.3g}"
    if value.startswith("{r:"):
        return ",".join(f"{float(v):.2g}" for v in re.findall(r"[rgba]:\s*(-?[\d.eE+-]+)", value))
    return value


def documents(text):
    marks = list(DOC.finditer(text))
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(text)
        yield int(m.group(1)), int(m.group(2)), bool(m.group(3)), m.start(), end, text[m.end():end]


def settings(body):
    """The main and the finer settings of one ParticleSystem document, as "field=value" lines."""
    coarse, strict, module, field, field_indent = [], [], "", None, 0
    for line in body.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        indent = len(line) - len(line.lstrip(" "))
        key, _, value = stripped.lstrip("- ").partition(":")
        value = value.strip()
        if indent <= 2 and not value and key.endswith("Module"):
            module = key
        elif indent <= 2 and not stripped.startswith("-"):
            module = ""
        if field is not None and (indent > field_indent or (indent == field_indent and stripped.startswith("-"))):
            if key in LEAVES:
                coarse.append(f"{field}.{key}={norm(value)}")
                continue
        else:
            field = None
            if key in COARSE:
                if value:
                    coarse.append(f"{key}={norm(value)}")
                field, field_indent = key, indent
                continue
        if key == "enabled" and module:
            strict.append(f"{module}.on={value}")
        elif GRADIENT.match(key):
            strict.append(f"{module}.{key}={norm(value)}")
        elif key in LEAVES:
            strict.append(f"{module}.{key}={norm(value)}")
    return coarse, strict


def signatures(body):
    """(coarse, strict) hashes of one ParticleSystem document."""
    coarse, strict = settings(body)
    h = lambda parts: hashlib.md5("\n".join(parts).encode()).hexdigest()[:12]
    return h(coarse), h(coarse + strict)


def ref_id(body, key):
    m = re.search(r"^  " + key + r": \{fileID: (-?\d+)", body, re.MULTILINE)
    return int(m.group(1)) if m else 0


def overrides(body):
    """Particle settings a prefab instance changes: [(target id, target guid, property, value)]."""
    found = re.findall(r"- target: \{fileID: (-?\d+), guid: ([0-9a-f]{32}),\s*type: \d+\}\s*\n\s*propertyPath: (.*?)\r?\n"
                       r"\s*value: ?(.*?)\r?\n\s*objectReference: \{(.*?)\}", body)
    return [(int(t), g, p, (REF.search(o).group(1) if REF.search(o) else norm(v)))
            for t, g, p, v, o in found if FX_PROPERTY.match(p)]


def analyse(text, climb=True):
    """climb=False: every unit is a topmost particle system itself, without the plain parents around it."""
    objects, transforms, systems, renderers = {}, {}, {}, {}
    components, scripts, instances = {}, {}, []
    for cls, fid, stripped, _, _, body in documents(text):
        if stripped:
            continue
        if cls == 1:
            m = NAME.search(body)
            objects[fid] = m.group(1).strip("'\"") if m else ""
            continue
        if cls == 1001:
            src = re.search(r"m_(?:SourcePrefab|ParentPrefab): \{[^}]*guid: ([0-9a-f]{32})", body)
            if src:
                instances.append({"id": fid, "guid": src.group(1), "fx": overrides(body),
                                  "parent": ref_id(body.replace("    m_TransformParent", "  m_TransformParent"), "m_TransformParent")})
            continue
        go = ref_id(body, "m_GameObject")
        if cls in (4, 224):
            transforms[fid] = (go, ref_id(body, "m_Father"), cls == 224)
        elif cls == 198:
            systems[go] = signatures(body)
        elif cls == 199:
            block = re.search(r"m_Materials:\s*\n((?:  - \{.*\}\r?\n)*)", body)
            renderers[go] = REF.findall(block.group(1)) if block else []
        elif cls == 114:
            m = re.search(r"^  m_Script: \{.*?guid: ([0-9a-f]{32})", body, re.MULTILINE)
            scripts.setdefault(go, []).append(m.group(1) if m else "")
        if go:
            components.setdefault(go, []).append(cls)
    if not systems:
        return {"units": [], "instances": instances, "foreign": 0}

    parent, children, rect = {}, {}, set()
    for go, father, is_rect in transforms.values():
        parent[go] = transforms[father][0] if father in transforms else 0
        children.setdefault(parent[go], []).append(go)
        if is_rect:
            rect.add(go)

    def ancestors(go):
        cur, seen = parent.get(go, 0), set()
        while cur and cur not in seen:
            seen.add(cur)
            yield cur
            cur = parent.get(cur, 0)

    def subtree(go):
        out, stack = [], [go]
        while stack:
            cur = stack.pop()
            out.append(cur)
            stack.extend(children.get(cur, []))
        return out

    foreign = {go for go, cl in components.items() if any(c in FOREIGN for c in cl)}
    tops = set()
    for go in systems:
        top = go
        for a in ancestors(go):
            if a in systems:
                top = a
        # A plain parent whose subtree is nothing but this effect belongs to it.
        for a in ancestors(top) if climb else ():
            below = subtree(a)
            if any(b in foreign for b in below) or CONTAINER.match(objects.get(a, "")):
                break
            if sum(1 for c in children.get(a, []) if any(b in systems for b in subtree(c))) > 6:
                break
            top = a
        tops.add(top)
    tops = {t for t in tops if not any(a in tops for a in ancestors(t))}

    units = []
    for top in tops:
        below = subtree(top)
        members = [b for b in below if b in systems]
        chain = [top] + list(ancestors(top))
        units.append({"id": top, "name": objects.get(top, ""), "path": "/".join(objects.get(a, "?") for a in reversed(chain)),
                      "ui": any(a in rect for a in chain),
                      "coarse": sorted(systems[m][0] for m in members), "strict": sorted(systems[m][1] for m in members),
                      "mats": sorted({m for b in members for m in renderers.get(b, [])}),
                      "scripts": sorted({s for b in below for s in scripts.get(b, [])}),
                      "foreign": sum(1 for b in below if b in foreign)})
    return {"units": units, "instances": instances, "foreign": len(foreign),
            "scripts": sorted({s for v in scripts.values() for s in v})}
