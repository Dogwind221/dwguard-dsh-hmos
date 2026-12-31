// Directory distribution. Only registered, typed operations are reachable.
// r = read, a = append an artifact, w = update/replace, x = invoke an external executor.
import Ajv from 'ajv';

const specs = {
  status: {
    '': ['r','Read the workflow phase and unread delivery count without acknowledging anything.','waitSeconds'],
    acknowledge: ['w','Mark displayed deliveries as read by advancing the inbox cursor.','']
  },
  spec: {
    read:['r','Read the frozen acceptance criteria for the current round.',''],
    validate:['r','Check the current task specification for missing or ambiguous acceptance criteria.',''],
    write:['w','Save a versioned specification and reset the review state.','title requirement spec constraints executor criteria']
  },
  prereview:{'':['w','Record pre-review findings and update dispatch eligibility.','findings note']},
  dispatch:{'':['w','Write a local execution brief after pre-review. This does not launch a model.','note']},
  audit_dimension:{'':['w','Update provisional evidence counts for one review dimension.','dimension passed failed note']},
  audit:{'':['w','Check evidence against the specification and write an acceptance or rework report.','checks findings note lightScan tokensUsed']},
  confirm:{
    accept:['w','Confirm an audited delivery only after the user explicitly accepts it.','note'],
    new_round:['w','Start the next workflow round after explicit user approval.','note']
  },
  knowledge:{
    sops:['r','List available standard operating procedures.','phase query limit'],
    sop:['r','Retrieve a procedure by ID.','sopId'],
    engineering:['r','Look up local engineering references.','query limit phase'],
    sediment:['w','Store reusable engineering observations in the workspace.','entries']
  },
  rules:{
    list:['r','List bundled acceptance rules, optionally by severity or dimension.','dimension severity limit'],
    search:['r','Search the local rules by text.','query dimension severity limit'],
    get:['r','Resolve a rule ID or alias and read the rule.','ruleId']
  },
  scan:{'':['a','Scan local ArkTS sources and store the findings in the project.','path includeWarnings mode requirement expectedCall']},
  shadow:{'':['w','Run an independent progress review and optionally record a local notification.','uiTree note notify']},
  code:{
    run:['x','Start DevEco Code on the dispatched local brief. May send project content to the configured model and modify files. Obtain explicit permission first.','dir model agent timeoutMinutes'],
    list:['r','List DevEco Code jobs for this project.',''],
    status:['r','Check the state and recent output of one DevEco Code job.','id'],
    stop:['w','Cancel an active DevEco Code job by its project job ID.','id']
  },
  harness:{
    status:['r','Inspect workflow checkpoints and state.',''],
    checkpoint:['w','Store a checkpoint for the active workflow step.','step note evidence'],
    resume:['w','Resume the workflow from a recorded checkpoint.','note step'],
    retry:['w','Record a retry for a failed workflow step.','step note error'],
    fail:['w','Mark a workflow step as failed and record the cause.','step note error'],
    fallback:['w','Record a lower workflow execution level.','step level note error'],
    close:['w','Close the current workflow record.','note evidence'],
    enqueue:['w','Add a workflow step to the local task queue.','step note'],
    queue:['r','Inspect queued tasks without claiming them.',''],
    claim:['w','Lease a queued task to a worker.','owner taskId leaseSeconds'],
    complete:['w','Mark a leased task complete.','taskId owner note evidence'],
    'task-fail':['w','Record failure of a leased task.','taskId owner error note']
  },
  calibration:{
    report:['r','Summarize recorded audits, confirmations and missed issues.',''],
    miss:['a','Record a user-reported issue missed by an earlier audit.','dimension note']
  },
  aesthetic:{
    'profile.list':['r','List saved design preferences.','area'],
    'profile.get':['r','Read one saved visual preference.','id area'],
    'profile.write':['w','Save a preference backed by user input.','area decision number unit color source confidence evidence'],
    'profile.remove':['w','Remove a saved design preference.','id'],
    'baseline.list':['r','List visual baselines for a page.','page state'],
    'baseline.save':['w','Save an approved screenshot or layout as a baseline after an accepted audit.','page state screenshot bounds'],
    compare:['a','Compare a local screenshot or layout with a saved baseline and report differences.','page state screenshot bounds pixelThreshold passRatio'],
    learn:['w','Derive preference suggestions from local feedback and apply them only when confirmed.','sources coldStart apply confirmed choice choices'],
    'template.list':['r','List visual templates.',''],
    'template.get':['r','Read one visual template.','name'],
    'template.export':['w','Export preferences as a local visual template.','name'],
    'template.import':['w','Merge a named template into saved preferences.','name strategy']
  },
  design:{
    'library.init':['w','Initialize the local design library in this workspace.',''],
    'library.ingest':['w','Index selected reference sources into the local design library.','sources'],
    'library.list':['r','List the indexed design cards.',''],
    stats:['r','Report design card and chunk counts for this workspace.',''],
    search:['a','Search local design references and record search usage.','query image imageText topK appType platform style module tone density'],
    recommend:['w','Record a ranked local design recommendation for the requested feature.','requirement appType platform style module tone density brandColors topK'],
    brief:['w','Write a design brief for the current task using local references.','topK request'],
    feedback:['w','Record feedback about a design request.','request choice entries note confirmed'],
    capture:['w','Add an approved design reference to the project.','page state title image preview tags kind name confirmed'],
    'capture-pack':['w','Capture a design pack after successful audit and approval.','name packName title page state tags confirmed supersedes'],
    'pack-feedback':['w','Record feedback on a design pack.','name packName verdict note'],
    benchmark:['a','Benchmark local design retrieval and save results.','suite topK'],
    'pack.list':['r','List design packs.',''],
    'pack.registry':['r','Read the local design pack registry.',''],
    'pack.migrate':['w','Migrate recorded design pack metadata.','name packName supersedes'],
    'pack.export':['w','Export a local design pack.','name packName'],
    'pack.import':['w','Import a local design pack into the library.','name packName']
  },
  deveco:{
    env:['a','Check local DevEco CLI and SDK availability.',''],
    build:['w','Build a trusted project. Project build scripts run and output files can be replaced.','module background'],
    sign:['w','Sign the local build using existing project signing settings.','module'],
    run:['w','Deploy and start a module on the selected test device.','module device apply background'],
    lint:['a','Run DevEco lint and record findings.','module'],
    device:['a','List devices known to DevEco and record the connection report.',''],
    uiHelp:['a','Read DevEco UI command help.',''],
    screenshot:['a','Capture the selected test screen as a local PNG. Only with explicit consent.','device'],
    layout:['a','Capture the selected test screen layout. Can include visible text.','device'],
    verify:['w','Run an approved device test plan and record evidence.','plan device bundle ability'],
    a11y:['a','Collect runtime accessibility evidence from the selected test screen.','device minTouch minContrast'],
    pipeline:['w','Sign, build, deploy, start and collect test screen evidence. Obtain explicit permission.','resume module device hap bundle ability apply'],
    attach:['a','Register an existing project file as evidence.','file'],
    jobs:['r','List local DevEco processes and recent job logs.','tail'],
    stop:['w','Cancel a DevEco job previously recorded by DwGuard.','job'],
    uiassert:['a','Check a selector against a test screen and record the result.','device selector expect count fingerprint regex timeoutMs window'],
    trace:['a','Collect a bounded runtime performance trace on a test device.','device duration categories bufferKb'],
    db:['a','Record the result of a read-only query on a test device database.','device db sql'],
    scenario:['w','Execute a specified local UI test scenario and record results. May interact with the device.','device scenario continueOnFailure'],
    stability:['w','Run an approved stability test against a test application.','device stability bundle ability duration'],
    'project.summary':['r','Summarize a project under the selected root.','path'],
    'project.audit':['a','Inspect permissions and package structure and record an audit.','path maxHapMb'],
    'compat.check':['a','Check project SDK compatibility and record a report.','sourceVersion targetVersion modules files'],
    'compat.versions':['a','List supported SDK compatibility versions.',''],
    'file.send':['w','Copy a local workspace file to the authorized device, potentially replacing its destination.','src dst device'],
    'file.recv':['w','Copy a test device file into the workspace, potentially replacing its destination.','src dst device'],
    'file.exist':['a','Check whether a path exists on the selected device.','src device'],
    'file.delete':['w','Delete a specified path on a test device after explicit confirmation.','src device'],
  }
};
for (const [family,ops,fields] of [
  ['log','raw crash hilog','device level crash follow pid keyword'],
  ['api','lookup versions list scan','module name path sourceVersion targetVersion files'],
  ['perf','memory startup frame','device bundle ability samples warmup duration'],
  ['app','list foreground info start install uninstall stop clearcache cleardata','device bundle ability hap'],
  ['emulator','list start stop create delete rotate volume fold battery geolocation scene sensor power shake','emulator device direction batteryLevel batteryStatus latitude longitude foldState sensor']
]) {
  for (const op of ops.split(' ')) {
    const mutates = (family==='app' || family==='emulator') && !['list','foreground','info'].includes(op) || family==='perf' && op==='startup';
    const mode = family==='api' && op!=='scan' ? 'r' : mutates ? 'w' : 'a';
    specs.deveco[family+'.'+op]=[mode,'Run the DevEco '+family+' '+op+' operation for the local project or selected test target.'+
      (mutates?' Confirm the target and state change first.':''),fields];
  }
}
export function operations(tools) {
  const routes = new Map();
  const ajv = new Ajv({strict:false, ownProperties:true});
  for (const [family,items] of Object.entries({board:{'':['r','Open the local HarmonyOS workbench.','']}, ...specs})) {
    const base = 'dwguard_'+family;
    const spec = tools.get(base).descriptor;
    for (const [key,[mode,description,fields]] of Object.entries(items)) {
      const [action,op] = key.split('.');
      const name = [base, ...key.split('.').filter(Boolean)].join('_').replaceAll('-','_').replace(/[A-Z]/g, c=>'_'+c.toLowerCase());
      const fixed = !key ? {} : family==='status' ? {markInboxRead:true}
        : family==='confirm' ? {decision:action} : {action};
      if(op) fixed[action==='pack'?'packOp':'op']=op;
      const properties={};
      const allowed=fields.split(' ').filter(Boolean);
      if(mode!=='r') allowed.push('commandId');
      for(const field of allowed) {
        const source=spec.inputSchema.properties[field];
        if (!source) throw Error(name+' has unknown parameter '+field);
        properties[field]=source;
      }
      const required=(spec.inputSchema.required??[]).filter(k=>!Object.hasOwn(fixed,k));
      const inputSchema={type:'object',properties,additionalProperties:false,...(required.length?{required}:{})};
      const initializes=['design','aesthetic','harness'].includes(family);
      const records=family==='deveco' && key!=='jobs';
      const annotations={readOnlyHint:mode==='r'&&!initializes&&!records,destructiveHint:mode==='w'||mode==='x',openWorldHint:mode==='x'||(family==='deveco' && ['build','run','pipeline','verify','scenario','sign','lint'].includes(key))};
      const effect=records?' Stores local evidence or command output.':initializes?' May initialize local project records.':'';
      if(routes.has(name)) throw Error('Duplicate directory operation '+name);
      routes.set(name,{base,fixed,validate:ajv.compile(inputSchema),
        descriptor:{...spec,name,description:description+effect,inputSchema,annotations}});
    }
  }
  return routes;
}
