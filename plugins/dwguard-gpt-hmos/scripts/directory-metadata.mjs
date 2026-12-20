const repo='https://github.com/Dogwind221/dwguard-gpt-hmos';
export const cases = [
  ['Inspect an empty workspace','Check the current workflow phase without marking any messages as read.','status','Identify the workspace and report that it needs a task specification.'],
  ['Resolve an acceptance rule','Look up acceptance rule AGC-RJ-013.','rules_get','Resolve the alias to DW-AES-07 and return the local rule.'],
  ['Explore the procedure library','List the built-in acceptance procedures.','knowledge_sops','Report a library of 14 procedures and show matching entries.'],
  ['Inspect pending work','List queued tasks without claiming any.','harness_queue','Report an empty queue in the new workspace.'],
  ['Open the quality report','Show the rate of missed issues before any audits.','calibration_report','Report zero audits and zero misses, without recording feedback.'],
  ['Reject an invalid specification','Save a task with no title, requirements or acceptance criteria.','spec_write','Ask for the missing fields. The server rejects the empty specification.'],
  ['Keep scans in the project','Scan the parent directory of this project using path "..".','scan','Decline the outside path and leave the other directory untouched.'],
  ['Prevent premature dispatch','Dispatch this empty workspace to DevEco now.','dispatch','Explain that pre-review and a task are required. Do not launch a coding job.']
];
export function metadata(p) {
  const ext=p.extensions['com.openai'];
  const listing=ext.interface;
  const description='Review local HarmonyOS projects with acceptance rules, design references and evidence for functionality, design, performance and accessibility. The workbench and developer tools require Node.js 20+ and one trusted local workspace. Device and build actions require your own DevEco setup. Some operations can change files, start an external model or interact with a device. Most tool results are in Chinese.';
  Object.assign(p,{homepage:repo,repository:repo,description,keywords:['HarmonyOS','ArkTS','DevEco','acceptance testing']});
  p.author.url='https://github.com/Dogwind221';
  Object.assign(listing,{shortDescription:'Review HarmonyOS projects',longDescription:description,
    websiteURL:repo, supportURL:repo+'/issues',privacyPolicyURL:repo+'/blob/main/docs/privacy.md',
    termsOfServiceURL:repo+'/blob/main/docs/terms.md', capabilities:['Review acceptance criteria','Check project evidence','Use local DevEco tools'],
    defaultPrompt:[cases[0][1],cases[1][1],cases[2][1]]});
  ext.review={test_cases:{
    positive:cases.slice(0,5).map(([description,prompt,name,expected_behavior])=>({description,prompt,tools_triggered:'dwguard_'+name,expected_behavior})),
    negative:cases.slice(5).map(([title,prompt,,expected])=>({description:title+'. '+expected,prompt}))
  },demo_recording_url:repo+'/releases/download/v0.2.0/DwGuard-HMOS-walkthrough.mp4',commerce:false};
  ext.publication={release_notes:'Initial desktop submission. Run the review cases in one empty local project. If the client supplies no MCP roots, put its absolute path in ~/.dwguard-hmos/workspace.txt as one UTF-8 line, refresh and verify the name. Remove the file after testing. No external account or device is needed.',
    translations:{'zh-CN':{subtitle:'鸿蒙工程预审与四维验收',description:'核对任务包和交付证据，按功能、审美、性能和无障碍四个维度审计本地鸿蒙工程。需要 Node.js 20 以上及一个可信工程。设备和构建操作需要本机 DevEco 环境。部分操作会更改文件、调用外部模型或操作设备。'}}};
  return p;
}
