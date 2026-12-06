import {basename, isAbsolute, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const entries = [
  'src/classicRegionCommand.ts',
  'src/classicRegionRules.ts',
  'src/regionConstruction.ts',
];
const configPath = resolve(root, 'tsconfig.json');
const config = ts.readConfigFile(configPath, ts.sys.readFile);
const configContent = config.error ? null : ts.parseJsonConfigFileContent(config.config, ts.sys, root);
const configErrors = config.error ? [config.error] : configContent.errors;
if (configErrors.length) {
  console.error(ts.formatDiagnosticsWithColorAndContext(configErrors, {
    getCanonicalFileName: file => file, getCurrentDirectory: () => root, getNewLine: () => '\n',
  }));
  process.exit(1);
}

const options = configContent.options;
const resolution = ts.createModuleResolutionCache(root, ts.sys.realpath, options);
const program = ts.createProgram(configContent.fileNames, options);
const checker = program.getTypeChecker();
const modules = new Map();
const repoPath = path => relative(root, path).replaceAll('\\', '/');
const reactPackage = /^(?:@types\/)?(?:react|react-dom)(?:\/|$)/;
const browserGlobals = new Set([
  'window', 'document', 'navigator', 'location', 'history', 'screen',
  'localStorage', 'sessionStorage', 'Image', 'Element', 'HTMLElement', 'SVGElement',
  'ResizeObserver', 'IntersectionObserver', 'MutationObserver', 'matchMedia',
  'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle',
]);
const editor = resolve(root, 'src/App.tsx');

function typeOnlyNamedBindings(bindings) {
  if (!bindings || !(ts.isNamedImports(bindings) || ts.isNamedExports(bindings))) return false;
  return bindings.elements.length > 0 && bindings.elements.every(element => element.isTypeOnly);
}

function moduleInfo(file) {
  if (modules.has(file)) return modules.get(file);
  let source = program.getSourceFile(file);
  if (!source) {
    const contents = ts.sys.readFile(file);
    if (contents === undefined) throw new Error('Cannot read ' + repoPath(file));
    source = ts.createSourceFile(file, contents, ts.ScriptTarget.Latest, true);
  }
  const edges = [];
  let browserUi;
  const lineFor = node => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;

  function visit(node) {
    let specifier;
    let typeOnly = false;
    if (ts.isImportDeclaration(node)) {
      specifier = node.moduleSpecifier;
      const clause = node.importClause;
      typeOnly = !!clause && (clause.isTypeOnly || (!clause.name && typeOnlyNamedBindings(clause.namedBindings)));
    } else if (ts.isExportDeclaration(node)) {
      specifier = node.moduleSpecifier;
      typeOnly = node.isTypeOnly || typeOnlyNamedBindings(node.exportClause);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      specifier = node.argument.literal;
      typeOnly = true;
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      specifier = node.moduleReference.expression;
      typeOnly = node.isTypeOnly;
    } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      specifier = node.arguments[0];
    }
    if (specifier && ts.isStringLiteralLike(specifier)) {
      const name = specifier.text;
      const result = ts.resolveModuleName(name, file, options, ts.sys, resolution).resolvedModule;
      const target = result?.resolvedFileName;
      const packageName = result?.packageId?.name;
      const location = target ? repoPath(target) : '';
      const forbidden = reactPackage.test(name) || reactPackage.test(packageName ?? '') || target === editor;
      const local = target && !isAbsolute(location) && !location.startsWith('../') &&
        !location.split('/').includes('node_modules');
      edges.push({file, line:lineFor(specifier), name, typeOnly, forbidden, target:local ? target : undefined});
    }
    if (browserUi === undefined) {
      if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) {
        browserUi = {line:lineFor(node), api:'JSX'};
      } else if (ts.isIdentifier(node) && browserGlobals.has(node.text)) {
        // Resolve the symbol so model properties and local names such as `document` stay legal.
        const symbol = checker.getSymbolAtLocation(node);
        if (symbol?.declarations?.some(declaration =>
          program.isSourceFileDefaultLibrary(declaration.getSourceFile()) &&
          basename(declaration.getSourceFile().fileName) === 'lib.dom.d.ts')) {
          browserUi = {line:lineFor(node), api:node.text};
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  const info = {edges, browserUi};
  modules.set(file, info);
  return info;
}

function visitGraph(entry, includeTypes) {
  const pending = [{file:resolve(root, entry), chain:[]}];
  const visited = new Set();
  const violations = [];
  let edgeCount = 0;
  for (const {file, chain} of pending) {
    if (visited.has(file)) continue;
    visited.add(file);
    if (file.endsWith('.json')) continue;
    const {edges, browserUi} = moduleInfo(file);
    if (browserUi) {
      violations.push({chain, reason:repoPath(file) + ':' + browserUi.line + ' uses browser UI (' + browserUi.api + ')'});
      continue;
    }
    for (const edge of edges) {
      if (!includeTypes && edge.typeOnly) continue;
      edgeCount++;
      if (edge.forbidden) {
        violations.push({chain:[...chain, edge], reason:'UI dependency'});
      } else if (edge.target && !visited.has(edge.target)) {
        pending.push({file:edge.target, chain:[...chain, edge]});
      }
    }
  }
  return {modules:visited.size, edgeCount, violations};
}

for (const entry of entries) {
  const runtime = visitGraph(entry, false);
  const full = visitGraph(entry, true);
  console.log(entry + ' — runtime ' + runtime.modules + ' modules / ' + runtime.edgeCount +
    ' edges; including types ' + full.modules + ' modules / ' + full.edgeCount + ' edges');
  for (const {chain, reason} of full.violations) {
    console.error(entry + ': ' + reason);
    for (const {file, line, name, typeOnly} of chain) {
      console.error('  ' + repoPath(file) + ':' + line + ' [' + (typeOnly ? 'type' : 'runtime') + '] → ' + name);
    }
    process.exitCode = 1;
  }
}
