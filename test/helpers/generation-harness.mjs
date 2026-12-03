import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';
import assert from 'node:assert/strict';
import {prepareGeometryPlan} from '../../src/geometryPlan.ts';

// Exercise the real App generation callbacks and helpers without a DOM.
// Only replace the final JSX return and React's hook storage; algorithms are unchanged.
const sourceUrl = new URL('../../src/App.tsx', import.meta.url);
const source = fs.readFileSync(sourceUrl, 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const app = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'App');
const lastReturn = app.body.statements.at(-1);
if (!ts.isReturnStatement(lastReturn)) throw new Error('App must end with its JSX return');
// The retained artwork belongs to the DOM renderer, not the generation harness.
const artworks = app.body.statements.flatMap(node => ts.isVariableStatement(node) ? [...node.declarationList.declarations] : []).filter(node => ['mapArtwork','fineArtwork','coarseTextures'].includes(node.name.getText(ast)));
let prefix = source.slice(0, lastReturn.getStart(ast));
for(const artwork of artworks.sort((a,b)=>b.initializer.getStart(ast)-a.initializer.getStart(ast)))if(artwork.initializer)prefix = prefix.slice(0, artwork.initializer.getStart(ast)) + 'undefined' + prefix.slice(artwork.initializer.end);
const instrumented = prefix + `return {
  acceptedLakeArtwork, removeSelectedSmallLake, startSmallLake, commitSmallLake, fineDraft, startFineDraft, changeFineDraft, saveFineDraft, cancelFineDraft, fineHover, setFineHover, switchFineStep, pickFine, fineCells, fineCandidates, fineReadCell, fineSummary, resolveFineExit,
  physicalGrid, fineDisplay, automaticFineError, previewOneMile, applyOneMilePreview, cancelOneMilePreview, editOneMileCell, getDocumentRevision:()=>documentRevision.current, getMapScale:()=>mapScaleRef.current,
  chooseKnaveProfile, changeGenerationMode, mutateKnaveContent, knaveDraft, knaveError, changeKnaveDraft, finishKnaveDraft, resetKnaveDraft, requestKnaveExit, resolveKnaveExit, knaveExitRequest, knavePanel,
  poiDraft, startPoiDraft, changePoiTarget, finishPoiDraft, resetPoiDraft, poiPreview, requestPoiExit, resolvePoiExit, poiExitRequest,
  regionDraft, startRegionDraft, changeRegionDraft, finishRegionDraft, resetRegionDraft, selectRegionTarget, regionPreview, editError,
  waterDraft, startWaterDraft, changeWaterDraft, toggleWaterHex, selectWholeWaterBody, finishWaterDraft, resetWaterDraft, waterPreview,
  requestRiverCommand, confirmRiverCommand, cancelRiverCommand, riverCommandPreview, changeRiverPreview, riverPreviewPlan, chooseMapRiver, riverFeatureTarget, roadFeatureResolution, updateRoadResolution, editRiverDocument, editRiverFeatures, riverDirectionArrows, rapidRiverEdgeKeys, riverWaterfalls, tags, mutateTag, fillMissingTags, obstacleDraft, obstacleChoices, startObstacleChoice, editObstacleDocument,
  riverDraft, startRiverDraft, appendRiverDraft, finishRiverDraft, resetRiverDraft, finishPathDrafts, riverDraftVertices,
  requestRoadRemoval, confirmNamedRoadRemoval:()=>confirmRoadRemoval?editRoadDocument({type:"remove",roadId:confirmRoadRemoval.roadId,segmentKey:confirmRoadRemoval.segmentKey},undefined,[],undefined,roadRemovalNames(confirmRoadRemoval.roadId,confirmRoadRemoval.segmentKey).map(([key])=>key)):false,
  roadDraft, startRoadDraft, appendRoadDraft, finishRoadDraft, resetRoadDraft, editRoadDocument, gmNotesByHexKey, changeNotesText, finishNotesGroup, openNotesEditor, toggleNotesEditor, recordGenerated, captureGenerationBackup,
  generationRef, seedInput, setSeedInput, setGenSizeCategory, applyWorldSeed, buildGenerationOptions, generateAt,
  regions, rivers, roads, candidateHexes, hexTerrainByKey, history, toponyms, toponymSeed, setToponyms,
  addFallbackTractToMap, safelyAddRegionToMap, createSaveData, restoreSnapshot: snapshot => restoreSnapshot({...snapshot, generation: snapshot.generation ?? cloneGenerationState(generationRef.current)}), deleteLastRegion,
  kingdoms, obstacles, generationMode, setGenerationMode, kingdomJob, startKingdom, advanceKingdom,
  generationError, pendingRegen, regenerateLastRegion, finishPendingRegeneration,
  handleImportJson, generateAt, setGenSizeCategory, setGenCoastal, resetMap, undoMap, redoMap, undoHistory, redoHistory, captureDocument, selectedHex, setSelectedHex,
  setSelectedHexBiomeOverride, resetSelectedHexBiomeOverride, setSelectedPoiKind, setSelectedCentralPoiKind,
  setSelectedWaterPoiKind, deleteSelectedWaterPoi, deleteSelectedPoi, isImporting,
  selectNameTarget, nameTargetHex, nameTargets, nameDraft, nameErrors, showNameTarget, requestNameTarget, changeNameDraft, changeOtherNameDraft, saveNameDraft, cancelNameDraft, applyDocument, setLanguage, language, setSelectedRegionBiome, regionBiomeReason, editMode, setEditMode
};` + source.slice(lastReturn.end) + `
export const testGeometry = { geometryPlanInput, toPixel, getLakesForRegions, getRiverWidth, getHexWidth, oneMileSources, regionMarkKeys, detailMapRiverGeometry, knaveFactsForMap, prepareKnaveGeneratedMap, WaterEditError, TagCapacityError, prepareRegionMapEdit, generateConnectedRegionFromAnchorImpl, generateFallbackTractFromAnchor, findFillableEnclosedEmptyAreas, getNewRiverLakeReentryViolation, getHexCornerPoints, getHexEdgeKeys, getHexNeighbors, hexKey, buildRiverGraphForRegion,
  findRiverEndpointsTouchingRegion, getCandidateHexes, generateRiverForRegion, assertHexcrawlSaveData,
  prepareWaterMapEdit, prepareRiverMapEdit, buildManualRiverGeometryContext, riverFeatureEligibility, buildRegionRiverNetwork, reconcileRegionRiverModel, completeRegionRiverEnds, addLakeAroundRiverSplitVertex, createInitialRiverSectors,
  countRoadPathRiverCrossings, findLowestRiverCrossingPathWithinWildRegion, getWildRoadCandidates, chooseBestWildRoadCandidate, collectSettledIncomingRoadPathsToTarget, generateRoadsForRegionImpl, findIncomingRoadEndpointsForRegion, getRoadEndpointHexKeysImpl,
  getSettledMainRoadLimit, getWildRegionTrailBuildCount, canBuildStandaloneWildRegionRoad,
  BIOMES, BIOME_COMPATIBILITY_MATRIX, isBiomesCompatible, chooseBiomeIdAtHeightLevel };
`;
const compiled = ts.transpileModule(instrumented, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX
}}).outputText;
const localRequire = createRequire(sourceUrl);
// Reuse compilation, not module exports or mutable world state. Every harness
// still executes a fresh module graph in its own VM and keeps its own RNG.
const compiledModes = new Map();

export function createGenerationHarness(seed = 1, search = '', language = 'ru', { onReconcileRegionRiverModel } = {}) {
  const state = [];
  let cursor = 0;
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
      return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
    },
    useRef(current) { const index=cursor++; if(!(index in state)) state[index]={current}; return state[index]; },
    useMemo: fn => fn(), useEffect() {}
  };
  const logs = [];
  const seededMath = Object.create(Math);
  seededMath.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const module = { exports: {} };
  const diagnostics = { exports: {} };
  let generatedRiverModel;
  let regionalRiverModel;
  let regionalRiverRouting;
  const context = vm.createContext({ module, exports: module.exports, Math: seededMath, Map, Set, JSON, crypto: {getRandomValues(a){ a[0]=seed >>> 0; return a; }},
    console: Object.fromEntries(['log', 'warn', 'error'].map(level => [level, (...args) => logs.push({ level, args })])),
    require: name => name === './riverModel/generation' ? generatedRiverModel : name === './riverModel/regionCompletion' ? regionalRiverModel : name === './riverModel/regionRouting' ? regionalRiverRouting : name === './riverModel/regionGeometry' ? loadMode(new URL('../../src/riverModel/regionGeometry.ts',import.meta.url)) : name==='./rendering/LakeWater'?{LakeWater:()=>null}:name==='./RefinedGeographyArtwork'?{RefinedGeographyArtwork:()=>null,RefinedLakeWater:()=>null}:name==='./OneMileArtwork'?{OneMileArtwork:()=>null}:name==='./OneMilePanel'?{OneMilePanel:()=>null}:name==='./MapWorldInfo'?{MapWorldInfo:()=>null}:name==='./CrowsVillageInfo'?{CrowsVillageInfo:()=>null}:name==='./tags/TagRow'?{TagRow:()=>null}:name==='./tags/KnaveContentRow'?{KnaveContentRow:()=>null}: (name.startsWith('./modes/') || name.startsWith('./rendering/') || name.startsWith('./tags/') || name === './worldRandom' || name === './saveValidation' || name === './manualWater' || name === './knaveClassic' || name === './seaIdentity' || name === './manualRivers' || name === './manualRiverGeometry' || name === './manualRiverDependencies') ? loadMode(new URL(`../../src/${name}.ts`, import.meta.url)) : name === './generationDiagnostics' ? diagnostics.exports : name === 'react' ? hooks : localRequire(name.startsWith('./') ? `${name}.ts` : name),
    performance, TextEncoder, TextDecoder, URLSearchParams, structuredClone, setTimeout, clearTimeout, window: { location: { search } }
  });
  const modeCache = new Map();
  function loadMode(url) {
    if(url.pathname.endsWith(".json"))return {default:JSON.parse(fs.readFileSync(url,"utf8"))};
    if (modeCache.has(url.href)) return modeCache.get(url.href).exports;
    const loaded = { exports: {} }; modeCache.set(url.href, loaded);
    let code = compiledModes.get(url.href);
    if (code === undefined) {
      code = ts.transpileModule(fs.readFileSync(url, 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
      if (url.pathname.endsWith('/regionCompletion.ts')) {
        code += `
          exports.replaceLakeReentryCheck = replacement => {
            const original = getNewRiverLakeReentryViolation;
            exports.getNewRiverLakeReentryViolation = getNewRiverLakeReentryViolation = replacement;
            return () => { exports.getNewRiverLakeReentryViolation = getNewRiverLakeReentryViolation = original; };
          };
        `;
      }
      if (url.pathname.endsWith('/regionRouting.ts')) {
        code += `
          exports.replaceCoastalEndpointCheck = replacement => {
            const original = getCoastalRiverEndpointHexes;
            getCoastalRiverEndpointHexes = replacement;
            return () => { getCoastalRiverEndpointHexes = original; };
          };
        `;
      }
      compiledModes.set(url.href, code);
    }
    const execute = vm.runInContext(`(function(exports,module,require){${code}\n})`,context);
    execute(loaded.exports,loaded,name=>loadMode(new URL(name.endsWith('.ts')||name.endsWith('.json')?name:`${name}.ts`,url)));
    return loaded.exports;
  }
  generatedRiverModel = loadMode(new URL('../../src/riverModel/generation.ts', import.meta.url));
  regionalRiverModel = loadMode(new URL('../../src/riverModel/regionCompletion.ts', import.meta.url));
  regionalRiverRouting = loadMode(new URL('../../src/riverModel/regionRouting.ts', import.meta.url));
  if (onReconcileRegionRiverModel) {
    const reconcile = generatedRiverModel.reconcileRegionRiverModel;
    generatedRiverModel.reconcileRegionRiverModel = (...args) => {
      const result = reconcile(...args);
      onReconcileRegionRiverModel(structuredClone(args), structuredClone(result));
      return result;
    };
  }
  Object.assign(diagnostics.exports, loadMode(new URL('../../src/generationDiagnostics.ts', import.meta.url)));
  vm.runInContext(compiled, context);
  // Browser dialogs are accepted by default; individual lifecycle tests exercise cancellation.
  const windowDefaults={location:{search},matchMedia:()=>({matches:false}),confirm:()=>true};
  context.window=windowDefaults;
  let localeInitialized = false;
  return {
    // Existing generator/error/name fixtures select their locale explicitly;
    // the production page's startup language is checked by browser acceptance.
    render() {
      cursor = 0;
      let app = module.exports.App();
      if (!localeInitialized) {
        localeInitialized = true;
        app.setLanguage(language);
        cursor = 0;
        app = module.exports.App();
      }
      return app;
    },
    geometry: module.exports.testGeometry, logs,
    guardRandom() { seededMath.random = () => { throw Error("Unexpected Math.random in world operation"); }; },
    setWindow(value) { context.window={...windowDefaults,...value}; },
    injectFunction(name, replacement) {
      if (name === 'getCoastalRiverEndpointHexes') return regionalRiverRouting.replaceCoastalEndpointCheck(replacement);
      if (name === 'getNewRiverLakeReentryViolation') return regionalRiverModel.replaceLakeReentryCheck(replacement);
      if (name === 'completeRegionRiverEnds') {
        const original = regionalRiverModel.completeRegionRiverEnds;
        regionalRiverModel.completeRegionRiverEnds = replacement;
        return () => { regionalRiverModel.completeRegionRiverEnds = original; };
      }
      if (name === 'reconcileRegionRiverModel') {
        const original = generatedRiverModel.reconcileRegionRiverModel;
        generatedRiverModel.reconcileRegionRiverModel = replacement;
        return () => { generatedRiverModel.reconcileRegionRiverModel = original; };
      }
      const original = vm.runInContext(name, context);
      context.__replacement = replacement;
      vm.runInContext(`${name} = __replacement`, context);
      return () => { context.__replacement = original; vm.runInContext(`${name} = __replacement`, context); };
    },
    failRegularGeneration() { vm.runInContext('exports.generateConnectedRegionFromAnchor = () => { throw new Error("injected regular failure"); }', context); }
  };
}


// Build a document the removed manual workflow could have saved, using its
// domain policy and the real serializer. Callers import it through the app.
export function prepareLegacyRefinedSave(harness) {
  const app = harness.render();
  const document = app.captureDocument();
  const plan = prepareGeometryPlan({
    ...harness.geometry.geometryPlanInput(document.map),
    scopePolicy: 'explicit_preview',
  });
  assert.equal(plan.status, 'prepared', JSON.stringify(plan.refs));
  const saved = app.createSaveData({...document, map: {...document.map, physicalGrid: plan.candidateState}});
  assert.equal(saved.version, 16);
  harness.geometry.assertHexcrawlSaveData(saved);
  return saved;
}
