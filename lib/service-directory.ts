type Service = {title:string;summary:string;href:string;cta:string;access:'Public'|'Sign-in required'|'Provider console'};
type Section = {id:string;title:string;summary:string;services:Service[]};
export const serviceDirectory:Section[]=[
 {id:'hosting',title:'Hosting & infrastructure',summary:'Organize where applications run and what must be checked before moving them.',services:[
  {title:'Hosting inventory',summary:'Record the target, application path and environment for each project.',href:'/infrastructure',cta:'Open infrastructure',access:'Sign-in required'},
  {title:'Provider profiles',summary:'Save project-scoped hosting and server profiles without entering secrets.',href:'/connections',cta:'Open Integrations',access:'Sign-in required'},
  {title:'Hostinger console',summary:'Open your own hPanel to manage hosting or mail. A saved profile does not grant access.',href:'https://hpanel.hostinger.com/',cta:'Open hPanel',access:'Provider console'},
  {title:'Database & recovery',summary:'Record bindings and recovery policies; execution and restore tests stay with the hosting provider.',href:'/databases',cta:'Open database inventory',access:'Sign-in required'},
 ]},
 {id:'domains',title:'Domains & security',summary:'Keep website routing, email records and access boundaries separate.',services:[
  {title:'Project domains',summary:'Record primary URLs and aliases in the project registry. This does not change DNS.',href:'/settings#project-settings',cta:'Open project settings',access:'Sign-in required'},
  {title:'DNS & TLS workflow',summary:'Verify DNS, HTTPS and mail records before and after a host change.',href:'#domain-workflow',cta:'Read the checklist',access:'Public'},
  {title:'Access & secrets',summary:'Review account boundaries and secret references; never place tokens in project notes.',href:'/security',cta:'Open security center',access:'Sign-in required'},
 ]},
 {id:'tools',title:'Tools & workflows',summary:'Open the working tools that are already part of the Ecosystem.',services:[
  {title:'Project Library',summary:'Search, filter, pin and open the projects in your workspace.',href:'/projects',cta:'Open projects',access:'Sign-in required'},
  {title:'Source control',summary:'Track repository, branch, runtime and build settings for each project.',href:'/source-control',cta:'Open source registry',access:'Sign-in required'},
  {title:'Release plans',summary:'Pin a commit and artifact, record rollback details and review the plan.',href:'/deployments',cta:'Open release plans',access:'Sign-in required'},
  {title:'Admin Studio',summary:'Create and save application management manifests. Manifests do not execute commands.',href:'/studio',cta:'Open Admin Studio',access:'Sign-in required'},
  {title:'Workspace export',summary:'Download configuration as JSON. This is not a live database backup.',href:'/settings#workspace-export',cta:'Open export settings',access:'Sign-in required'},
 ]},
 {id:'information',title:'Information & status',summary:'Distinguish recorded plans from the evidence of a working release.',services:[
  {title:'Monitoring',summary:'Run manual HTTPS checks on supported registered websites; results show the observed response.',href:'/monitoring',cta:'Open monitoring',access:'Sign-in required'},
  {title:'Roadmap',summary:'Track planned work and mark progress. Completing a task does not deploy it.',href:'/roadmap',cta:'Open roadmap',access:'Sign-in required'},
  {title:'Activity log',summary:'Review the workspace audit trail and export matching entries.',href:'/activity',cta:'Open activity log',access:'Sign-in required'},
  {title:'Public sitemap',summary:'Find the public pages available to search engines and other readers.',href:'/sitemap.xml',cta:'Open sitemap',access:'Public'},
 ]},
 {id:'company',title:'Company',summary:'Learn who publishes the Ecosystem and what it is for.',services:[
  {title:'About the Ecosystem',summary:'Learn what the Control Center does and which records require sign-in.',href:'/about',cta:'About Ecosystem',access:'Public'},
  {title:'Silent Bot Online',summary:'Visit the Silent Bot Online website, separate from this operations workspace.',href:'https://silentbot.online/',cta:'Visit Silent Bot Online',access:'Public'},
 ]},
 {id:'support',title:'Guides & support',summary:'Use the right checklist before support, migration or release work.',services:[
  {title:'Production release guide',summary:'Follow the sequence from project setup to verification and rollback.',href:'#release-workflow',cta:'Read the release guide',access:'Public'},
  {title:'Report an issue to your team',summary:'Record what failed in the roadmap with the affected project and observed result. Do not attach secrets.',href:'/roadmap',cta:'Open issue tracking',access:'Sign-in required'},
  {title:'Workspace storage check',summary:'Check whether this Control Center can read its records and audit tables.',href:'/settings#workspace-runtime',cta:'Open storage check',access:'Sign-in required'},
 ]},
];

export function normalizeServiceQuery(value:unknown){
 return typeof value==='string'? value.normalize('NFKC').trim().slice(0,120):'';
}
export function filterServiceDirectory(query:unknown,category:unknown){
 const text=normalizeServiceQuery(query);
 const terms=text.toLowerCase().split(/\s+/).filter(Boolean);
 const section=typeof category==='string'&&serviceDirectory.some(group=>group.id===category)?category:'';
 const groups=serviceDirectory.filter(group=>!section||group.id===section).map(group=>({...group,
  services:group.services.filter(entry=>terms.every(word=>[group.title,entry.title,entry.summary,entry.access].join(' ').toLowerCase().includes(word))),
 })).filter(group=>group.services.length);
 return {text,section,groups,total:groups.reduce((n,group)=>n+group.services.length,0)};
}
