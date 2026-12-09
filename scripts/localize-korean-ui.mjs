import fs from "node:fs";
import path from "node:path";
import { parseSync } from "rolldown/utils";

const root = path.resolve(import.meta.dirname, "../src");
const uiTranslationFile = path.join(root, "shared/i18n/uiTranslation");
const keys = JSON.parse(
  fs.readFileSync(path.join(root, "locales/ui-keys.json"), "utf8"),
);
const shape = (s) => s.replace(/\s*(\{\d+\})\s*/g, "$1");
const straight = (s) => s.replace(/[\u2018\u2019]/g, "'");
const byShape = new Map(Object.keys(keys).map((s) => [shape(s), s]));
const byStraight = new Map(Object.keys(keys).map((s) => [straight(s), s]));
const byStraightShape = new Map(
  Object.keys(keys).map((s) => [shape(straight(s)), s]),
);
const write = process.argv.includes("--write");

const targetRoots = ["app", "bundled", "features", "plugins", "shared"];

const visible = new Set([
  "label",
  "title",
  "headerSubtitle",
  "description",
  "placeholder",
  "aria-label",
  "ariaLabel",
  "tooltip",
  "hint",
  "helpText",
  "emptyMessage",
  "subcopy",
  "alt",
  "legend",
  "message",
  "subtitle",
  "heading",
  "summary",
  "caption",
  "emptyTitle",
  "emptyDescription",
  "dialogTitle",
  "dialogDescription",
  "confirmLabel",
  "cancelLabel",
]);

function visibleName(name) {
  if (!name || ["typeLabel", "kindLabel"].includes(name)) return false;
  return (
    visible.has(name) ||
    /(?:Title|Subtitle|Description|Label|Action|Hint|Placeholder|Message|Caption|Tooltip|Subcopy)$/.test(
      name,
    )
  );
}

const report = { files: [], untranslated: [], total: 0 };

function all(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory() ? all(path.join(dir, e.name)) : [path.join(dir, e.name)],
    );
}

function normalize(s) {
  return s.replace(/\s+/g, " ").trim();
}

function uiTranslationImportPath(filename) {
  let rel = path
    .relative(path.dirname(filename), uiTranslationFile)
    .replaceAll(path.sep, "/");
  if (!rel.startsWith(".")) rel = `./${rel}`;
  return rel;
}

function jsxText(s) {
  s = s.replace(
    /&(?:amp|lt|gt|quot|apos|nbsp);/g,
    (x) =>
      ({
        "&amp;": "&",
        "&lt;": "<",
        "&gt;": ">",
        "&quot;": '"',
        "&apos;": "'",
        "&nbsp;": "\u00a0",
      })[x],
  );
  const lines = s.split(/\r\n|\n|\r/);
  let last = 0;
  lines.forEach((l, i) => {
    if (/[^ \t]/.test(l)) last = i;
  });
  return lines
    .map((l, i) => {
      l = l.replace(/\t/g, " ");
      if (i) l = l.replace(/^ +/, "");
      if (i < lines.length - 1) l = l.replace(/ +$/, "");
      return l + (l && i !== last ? " " : "");
    })
    .join("");
}

function getLine(text, offset) {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

function attachParents(node, parent = null) {
  if (!node || typeof node !== "object") return;
  node._parent = parent;
  for (const key of Object.keys(node)) {
    if (key === "_parent") continue;
    const val = node[key];
    if (Array.isArray(val)) {
      for (const item of val) {
        if (item && typeof item === "object" && typeof item.type === "string") {
          attachParents(item, node);
        }
      }
    } else if (val && typeof val === "object" && typeof val.type === "string") {
      attachParents(val, node);
    }
  }
}

function forEachChild(node, fn) {
  if (!node || typeof node !== "object") return;
  for (const key of Object.keys(node)) {
    if (key === "_parent") continue;
    const val = node[key];
    if (Array.isArray(val)) {
      for (const item of val) {
        if (item && typeof item === "object" && typeof item.type === "string") {
          fn(item);
        }
      }
    } else if (val && typeof val === "object" && typeof val.type === "string") {
      fn(val);
    }
  }
}

function jsxAttrName(attr) {
  if (!attr?.name) return "";
  if (attr.name.type === "JSXIdentifier") return attr.name.name;
  if (attr.name.type === "JSXNamespacedName")
    return `${attr.name.namespace.name}:${attr.name.name.name}`;
  return "";
}

function propKeyName(prop) {
  if (!prop || prop.computed) return "";
  if (prop.key.type === "Identifier") return prop.key.name;
  if (prop.key.type === "Literal" && typeof prop.key.value === "string")
    return prop.key.value;
  return "";
}

function isStringLiteral(n) {
  return (
    (n.type === "Literal" && typeof n.value === "string") ||
    (n.type === "TemplateLiteral" && n.expressions.length === 0)
  );
}

function stringValue(n) {
  if (n.type === "Literal") return String(n.value);
  if (n.type === "TemplateLiteral") return n.quasis[0]?.value?.cooked ?? "";
  return "";
}

function isFunctionLike(n) {
  return (
    n.type === "FunctionDeclaration" ||
    n.type === "FunctionExpression" ||
    n.type === "ArrowFunctionExpression"
  );
}

function isComponent(n) {
  if (n.type === "FunctionDeclaration")
    return Boolean(n.id?.name && /^[A-Z]/.test(n.id.name));
  if (
    n.type !== "ArrowFunctionExpression" &&
    n.type !== "FunctionExpression"
  )
    return false;
  let p = n._parent;
  while (
    p &&
    (p.type === "CallExpression" ||
      p.type === "ParenthesizedExpression" ||
      p.type === "TSAsExpression")
  )
    p = p._parent;
  return Boolean(
    p &&
      p.type === "VariableDeclarator" &&
      p.id?.type === "Identifier" &&
      /^[A-Z]/.test(p.id.name),
  );
}

function containsJsx(n) {
  let found = false;
  function walk(c) {
    if (found) return;
    if (c !== n && isFunctionLike(c)) return;
    if (
      c.type === "JSXElement" ||
      c.type === "JSXFragment"
    ) {
      found = true;
      return;
    }
    forEachChild(c, walk);
  }
  walk(n);
  return found;
}

function needsSubscription(fn, text) {
  let hook = false;
  function walk(n) {
    if (hook) return;
    if (n !== fn.body && isFunctionLike(n)) return;
    if (
      n.type === "CallExpression" &&
      /(?:^|\.)use[A-Z]/.test(text.slice(n.callee.start, n.callee.end))
    ) {
      hook = true;
      return;
    }
    forEachChild(n, walk);
  }
  if (fn.body) walk(fn.body);
  const p = fn._parent;
  const memo =
    p?.type === "CallExpression" &&
    /(?:^|\.)memo$/.test(text.slice(p.callee.start, p.callee.end));
  return hook || memo;
}

function displayExpression(n) {
  if (!n || n.type !== "JSXExpressionContainer") return false;
  return (
    n._parent?.type !== "JSXAttribute" || visibleName(jsxAttrName(n._parent))
  );
}

function insideConstAssertion(node) {
  let p = node._parent;
  while (p) {
    if (
      p.type === "TSAsExpression" &&
      p.typeAnnotation?.type === "TSTypeReference" &&
      p.typeAnnotation.typeName?.name === "const"
    )
      return true;
    if (p.type === "TSSatisfiesExpression") return true;
    p = p._parent;
  }
  return false;
}

function displayInitializer(context) {
  if (!context) return false;
  let name = "";
  if (
    context.type === "VariableDeclarator" &&
    context.id?.type === "Identifier"
  ) {
    name = context.id.name;
  } else if (
    context.type === "AssignmentPattern" &&
    context.left?.type === "Identifier"
  ) {
    name = context.left.name;
  } else {
    return false;
  }
  if (
    !/^(?:label|title|description|placeholder|hint)$|(?:Label|Title|Description|Placeholder|Hint|Caption|ErrorMessage)$/.test(
      name,
    ) ||
    ["typeLabel", "kindLabel"].includes(name)
  )
    return false;
  let owner = context._parent;
  while (owner && !isFunctionLike(owner)) owner = owner._parent;
  return Boolean(owner);
}

const filesToScan = targetRoots.flatMap((dir) => all(path.join(root, dir)));

for (const filename of filesToScan) {
  const rel = path.relative(root, filename);
  if (
    !/\.tsx?$/.test(filename) ||
    /\.d\.ts$/.test(filename) ||
    /\.(test|jsdom-test|fixture|stories)\./.test(filename) ||
    rel.startsWith("shared/i18n/") ||
    rel.includes("/__tests__/") ||
    rel.includes("/fixtures/")
  )
    continue;

  const text = fs.readFileSync(filename, "utf8");
  const processed = text.includes("// Buzz source localisation:");
  const parsed = parseSync(filename, text);
  if (parsed.errors.length > 0) continue;
  const ast = parsed.program;
  attachParents(ast, null);

  const edits = [];
  const uses = [];
  const functions = [];
  let needsT = false;
  let needsMessage = false;

  const replace = (node, value) =>
    edits.push({ start: node.start, end: node.end, value });

  function known(source) {
    const s = normalize(source);
    return (
      (keys[s] !== undefined ? s : undefined) ??
      byStraight.get(straight(s)) ??
      byShape.get(shape(s)) ??
      byStraightShape.get(shape(straight(s)))
    );
  }

  function call(source, values, rich = false) {
    const prefix = source.match(/^\s*/)?.[0] ?? "";
    const suffix = source.match(/\s*$/)?.[0] ?? "";
    source = prefix + (known(source) || source.trim()) + suffix;
    if (rich) needsMessage = true;
    else needsT = true;
    uses.push(normalize(source));
    return `${rich ? "uiMessage" : "uiT"}(${JSON.stringify(source)}${values ? `, { ${values.map((v, i) => `p${i}: ${v}`).join(", ")} }` : ""})`;
  }

  function skipJsx(n) {
    let p = n._parent;
    while (p) {
      if (p.type === "JSXElement") {
        const tagNode = p.openingElement?.name;
        const tag =
          tagNode?.type === "JSXIdentifier" ? tagNode.name : "";
        if (["code", "pre", "textarea"].includes(tag)) return true;
        if (
          p.openingElement?.attributes?.some(
            (a) =>
              a.type === "JSXAttribute" &&
              ["contentEditable", "data-no-translate"].includes(jsxAttrName(a)),
          )
        )
          return true;
      }
      p = p._parent;
    }
    return false;
  }

  function visit(n) {
    if (
      !processed &&
      isComponent(n) &&
      n.body &&
      containsJsx(n.body) &&
      needsSubscription(n, text)
    )
      functions.push(n);

    if (n.type === "JSXElement" && !skipJsx(n) && n.children.length > 1) {
      const replaced = new Set();
      let group = [];
      function flush() {
        const values = [];
        let source = "";
        let rich = false;
        for (const c of group) {
          if (c.type === "JSXText") source += jsxText(c.value);
          else if (c.expression && c.expression.type !== "JSXEmptyExpression") {
            if (isStringLiteral(c.expression))
              source += stringValue(c.expression);
            else {
              source += `{${values.length}}`;
              values.push(text.slice(c.expression.start, c.expression.end));
              function checkRich(x) {
                if (x.type === "JSXElement" || x.type === "JSXFragment")
                  rich = true;
                forEachChild(x, checkRich);
              }
              checkRich(c.expression);
            }
          }
        }
        if (values.length && known(source)) {
          edits.push({
            start: group[0].start,
            end: group.at(-1).end,
            value: `{${call(normalize(source), values, rich)}}`,
          });
          for (const c of group) replaced.add(c);
        }
        group = [];
      }
      for (const c of n.children) {
        if (c.type === "JSXText" || c.type === "JSXExpressionContainer")
          group.push(c);
        else flush();
      }
      flush();
      if (replaced.size) {
        visit(n.openingElement);
        for (const c of n.children) if (!replaced.has(c)) visit(c);
        return;
      }
    }

    if (n.type === "JSXText" && !skipJsx(n)) {
      const source = jsxText(n.value);
      if (known(source)) replace(n, `{${call(source)}}`);
      else if (/[A-Za-z]{2}/.test(source))
        report.untranslated.push({
          file: rel,
          line: getLine(text, n.start),
          source: normalize(source),
          kind: "text",
        });
      return;
    }

    if (isStringLiteral(n)) {
      const val = stringValue(n);
      const p = n._parent;
      // Skip object property keys, import sources, TS literal types
      if (
        !p ||
        p.type === "ImportDeclaration" ||
        p.type === "ExportNamedDeclaration" ||
        p.type === "ExportAllDeclaration" ||
        p.type === "TSLiteralType" ||
        (p.type === "Property" && p.key === n)
      )
        return;

      const attr = p.type === "JSXAttribute" && visibleName(jsxAttrName(p));
      const prop =
        p.type === "Property" &&
        p.kind === "init" &&
        !p.shorthand &&
        visibleName(propKeyName(p)) &&
        p.value === n &&
        !insideConstAssertion(p);
      const expr = displayExpression(p);
      const branch =
        (p.type === "ConditionalExpression" ||
          p.type === "LogicalExpression") &&
        (() => {
          let q = p;
          while (
            q &&
            (q.type === "ParenthesizedExpression" ||
              q.type === "ConditionalExpression" ||
              (q.type === "LogicalExpression" &&
                ["??", "||", "&&"].includes(q.operator)))
          )
            q = q._parent;
          return q && displayExpression(q);
        })();
      const calleeText =
        p.type === "CallExpression"
          ? text.slice(p.callee.start, p.callee.end)
          : "";
      const toast =
        p.type === "CallExpression" &&
        p.arguments[0] === n &&
        /^toast(?:\.|\(|$)/.test(calleeText);

      let context = p;
      while (
        context &&
        (context.type === "ConditionalExpression" ||
          context.type === "ParenthesizedExpression" ||
          (context.type === "LogicalExpression" &&
            ["??", "||"].includes(context.operator)))
      )
        context = context._parent;

      const contextCallee =
        context?.type === "CallExpression"
          ? text.slice(context.callee.start, context.callee.end)
          : "";
      const errorCopy =
        context?.type === "CallExpression" &&
        /^set(?:\w*Error(?:Message)?|StatusMessage)$/.test(contextCallee) &&
        context.arguments[0] &&
        context.arguments[0].start <= n.start;
      const toastFallback =
        context?.type === "CallExpression" &&
        /^toast\./.test(contextCallee) &&
        context.arguments[0]?.start <= n.start &&
        context.arguments[0]?.end >= n.end;
      const copyProperty =
        context?.type === "Property" &&
        context.kind === "init" &&
        context.value.start <= n.start &&
        visibleName(propKeyName(context)) &&
        !insideConstAssertion(context);

      if (
        (attr ||
          prop ||
          expr ||
          branch ||
          toast ||
          errorCopy ||
          toastFallback ||
          displayExpression(context) ||
          displayInitializer(context) ||
          copyProperty) &&
        !skipJsx(n)
      ) {
        if (known(val)) {
          const translated = call(val);
          if (attr) replace(n, `{${translated}}`);
          else if (prop)
            replace(
              p,
              `get ${text.slice(p.key.start, p.key.end)}() { return ${translated}; }`,
            );
          else replace(n, translated);
        } else if (/[A-Za-z]{2}/.test(val) && val.length > 2)
          report.untranslated.push({
            file: rel,
            line: getLine(text, n.start),
            source: val,
            kind: prop ? "label" : attr ? "attribute" : "expression",
          });
      }
      return;
    }

    if (
      n.type === "TemplateLiteral" &&
      n.expressions.length > 0 &&
      !skipJsx(n)
    ) {
      let source = n.quasis[0]?.value?.cooked ?? "";
      const values = [];
      for (let i = 0; i < n.expressions.length; i++) {
        source += `{${values.length}}${n.quasis[i + 1]?.value?.cooked ?? ""}`;
        values.push(text.slice(n.expressions[i].start, n.expressions[i].end));
      }
      const p = n._parent;
      const visibleProp =
        p?.type === "Property" &&
        p.kind === "init" &&
        visibleName(propKeyName(p)) &&
        !insideConstAssertion(p);
      let context = p;
      while (
        context &&
        (context.type === "ConditionalExpression" ||
          context.type === "ParenthesizedExpression" ||
          (context.type === "LogicalExpression" &&
            ["??", "||"].includes(context.operator)))
      )
        context = context._parent;
      const render = displayExpression(context) || visibleProp;
      const contextCallee =
        context?.type === "CallExpression"
          ? text.slice(context.callee.start, context.callee.end)
          : "";
      const errorCopy =
        context?.type === "CallExpression" &&
        /^set(?:\w*Error(?:Message)?|StatusMessage)$/.test(contextCallee);
      const toast =
        p?.type === "CallExpression" &&
        p.arguments[0] === n &&
        text.slice(p.callee.start, p.callee.end).startsWith("toast");
      if (render || toast || errorCopy || displayInitializer(context)) {
        if (known(source)) replace(n, call(source, values));
        else if (/[A-Za-z]{2}/.test(source))
          report.untranslated.push({
            file: rel,
            line: getLine(text, n.start),
            source,
            kind: "template",
          });
      }
      return;
    }

    forEachChild(n, visit);
  }

  visit(ast);

  // Only add useUiLanguage subscription to components in files that actually render UI
  // (or have translated call sites / read translated label getters).
  const activeFunctions =
    uses.length > 0 || /\.tsx$/.test(filename) ? functions : [];

  for (const fn of activeFunctions) {
    const body = fn.body;
    let hasMemo = false;
    function walkMemo(n) {
      if (n !== body && isComponent(n)) return;
      if (
        n.type === "CallExpression" &&
        /(?:^|\.)useMemo$/.test(text.slice(n.callee.start, n.callee.end)) &&
        n.arguments[1]?.type === "ArrayExpression" &&
        /uiT\(|\.label\b|\.title\b|\.description\b/.test(
          text.slice(n.arguments[0].start, n.arguments[0].end),
        )
      ) {
        const a = n.arguments[1];
        const inner = text.slice(a.start + 1, a.end - 1).trim();
        const needsComma = inner.length > 0 && !inner.endsWith(",");
        edits.push({
          start: a.end - 1,
          end: a.end - 1,
          value: `${needsComma ? ", " : ""}__buzzLanguage`,
        });
        hasMemo = true;
      }
      forEachChild(n, walkMemo);
    }
    walkMemo(body);
    const hook = hasMemo
      ? "const __buzzLanguage = useUiLanguage();"
      : "useUiLanguage();";
    if (body.type === "BlockStatement") {
      edits.push({
        start: body.start + 1,
        end: body.start + 1,
        value: `\n  ${hook}\n`,
      });
    } else {
      edits.push({
        start: body.start,
        end: body.start,
        value: `{ ${hook} return (`,
      });
      edits.push({ start: body.end, end: body.end, value: "); }" });
    }
  }

  if (!edits.length) continue;

  const importPath = uiTranslationImportPath(filename);
  const imports = [
    ...(needsMessage ? ["uiMessage"] : []),
    ...(needsT ? ["uiT"] : []),
    ...(activeFunctions.length ? ["useUiLanguage"] : []),
  ].filter(
    (name) =>
      !new RegExp(
        `import \\{[^}]*\\b${name}\\b[^}]*\\} from ["'][^"']*uiTranslation["']`,
      ).test(text),
  );

  const replacements = edits
    .filter((e) => e.start !== e.end)
    .sort((a, b) => a.start - b.start);
  for (let i = 1; i < replacements.length; i++)
    if (replacements[i].start < replacements[i - 1].end)
      throw new Error(`Overlapping localisation edits in ${rel}`);

  let next = text;
  for (const e of edits.sort((a, b) => b.start - a.start || b.end - a.end))
    next = next.slice(0, e.start) + e.value + next.slice(e.end);

  next =
    (processed
      ? ""
      : "// Buzz source localisation: authored UI strings only; user values stay unchanged.\n") +
    (imports.length
      ? `import { ${imports.join(", ")} } from "${importPath}";\n`
      : "") +
    next;

  if (write) fs.writeFileSync(filename, next);
  report.files.push({
    file: rel,
    messages: uses.length,
    components: activeFunctions.length,
  });
  report.total += uses.length;
}

const reportIndex = process.argv.indexOf("--report");
if (reportIndex >= 0)
  fs.writeFileSync(
    process.argv[reportIndex + 1],
    JSON.stringify(report, null, 2) + "\n",
  );

console.log(
  JSON.stringify({
    write,
    files: report.files.length,
    translatedCallSites: report.total,
    untranslatedCandidates: report.untranslated.length,
  }),
);
