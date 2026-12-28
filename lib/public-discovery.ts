import { filterServiceDirectory } from './service-directory';
export const SITE='https://ecosystem.silentbot.online';
export const PUBLISHER='https://silentbot.online/';
export const aboutDescription='SilentBot Ecosystem is the operations workspace from Silent Bot Online for organizing software projects, environment settings and release plans.';
export const publicLinks=[['About Silent Bot Online',PUBLISHER+'about'],['Contact',PUBLISHER+'contact'],['Support',PUBLISHER+'support'],['Privacy policy',PUBLISHER+'privacy-policy'],['Terms of service',PUBLISHER+'terms-of-service'],['Community guidelines',PUBLISHER+'guidelines']] as const;
export const supportEmail='support@silentbot.online';
// Public publisher details from https://silentbot.online/contact.
const telephone = '+15304816886';
const organization = {
 '@type': 'Organization', '@id': PUBLISHER+'#organization',
 name: 'Silent Bot Online', url: PUBLISHER, logo: SITE+'/silentbot-brand-512.png',
 sameAs: ['https://github.com/Silentbot-online','https://www.youtube.com/channel/UCgIkzrTH_ZXT1-eB85FWiFw'],
 telephone, email: supportEmail,
 address: {
  '@type': 'PostalAddress', name: 'Silent Workspace HQ',
  addressLocality: 'Dallas', addressRegion: 'Texas', addressCountry: 'US',
 },
 contactPoint: {
  '@type': 'ContactPoint', contactType: 'customer support', telephone,
  email: supportEmail, url: PUBLISHER+'contact',
 },
};
// The private root may identify its public publisher without publishing workspace data.
export function privateRootPublicAttribution(){
 const graph=publicSchema('/about',aboutDescription)['@graph'];
 return {'@context':'https://schema.org','@graph':graph.slice(0,3)};
}
export function publicSchema(path:'/about'|'/services',description:string){
 const url=SITE+path;
 return {'@context':'https://schema.org','@graph':[organization,{'@type':'WebSite','@id':SITE+'/#website',name:'SilentBot Ecosystem',url:SITE+'/',publisher:{'@id':organization['@id']}},{'@type':'WebApplication','@id':SITE+'/#application',name:'SilentBot Ecosystem',url:SITE+'/',description:aboutDescription,applicationCategory:'BusinessApplication',operatingSystem:'Web browser',publisher:{'@id':organization['@id']}},{'@type':path==='/about'?'AboutPage':'CollectionPage','@id':url+'#page',url,name:path==='/about'?'About SilentBot Ecosystem':'SilentBot Ecosystem Services',description,isPartOf:{'@id':SITE+'/#website'},about:{'@id':SITE+'/#application'}}]};
}
export const release=[
 ['Choose a project','/projects','Find the correct workspace project.'],
 ['Confirm environment and settings','/settings#project-settings','Use separate staging and production targets.'],
 ['Prepare and review a release plan','/deployments','Record the commit, artifact, backup and rollback reference.'],
 ['Deploy in the provider console','/connections','Use the authenticated provider; this catalog does not deploy or buy services.'],
 ['Verify and record the result','/monitoring','Check your live endpoints and keep the observed result.'],
];
export const domains=[
 ['Review registered website URLs','/settings#project-settings','Identify the exact domain or subdomain to change.'],
 ['Open your DNS provider','https://hpanel.hostinger.com/','Check ownership, current routing and mail records before making changes.'],
 ['Verify HTTPS and track the result','/monitoring','Test the destination and TLS without changing unrelated DNS records.'],
];

const contactMarkdown='\n\n## Official information and support\n\n'+publicLinks.map(([label,url])=>`- [${label}](${url})`).join('\n')+'\n- Public support email: '+supportEmail+'\n';
export function publicDoc(path:string,params:URLSearchParams){
 if(path==='/') return [
  '# SilentBot Ecosystem Control Center',
  aboutDescription,
  'Sign in to open your workspace. Projects, connections, release plans and activity are private.',
  '## Public pages',
  '- [About SilentBot Ecosystem]('+SITE+'/about)\n- [Service directory]('+SITE+'/services)',
  '## Publisher',
  '[Silent Bot Online]('+PUBLISHER+') at Silent Workspace HQ, Dallas, Texas, USA\n\n'+
  '[Call +1 530 481 6886](tel:'+telephone+')',
 ].join('\n\n')+contactMarkdown;
 if(path==='/about') return `# About SilentBot Ecosystem\n\n${aboutDescription}\n\n## What the workspace does\n\n- Organizes projects and records separate development, staging and production settings.\n- Stores release plans, manual availability checks and workspace change history.\n- Keeps project records and account information behind sign-in.\n\nSaved provider profiles describe intended connections. They do not grant provider access or execute a deployment.\n\n[Browse services](${SITE}/services) | [Silent Bot Online](${PUBLISHER})\n`+contactMarkdown;
 if(path==='/services') {
  const view=filterServiceDirectory(params.get('q'),params.get('category'));
  // All content comes exclusively from verified static public catalog; never echo an input.
  return '# SilentBot Ecosystem Services\n\nFind the right place to manage projects, hosting, domains and releases.\n\n'+view.groups.map(g=>`## ${g.title}\n\n${g.summary}\n\n`+g.services.map(e=>`- **${e.title}** (${e.access}): ${e.summary} [${e.cta}](${new URL(e.href,SITE+'/services').href})`).join('\n')).join('\n\n')+'\n\n## Production release workflow\n\n'+release.map(([label,href,detail],i)=>`${i+1}. [${label}](${new URL(href,SITE+'/services').href}): ${detail}`).join('\n')+'\n\n## Domain & DNS workflow\n\n'+domains.map(([label,href,detail],i)=>`${i+1}. [${label}](${new URL(href,SITE+'/services').href}): ${detail}`).join('\n')+'\n\n[Public service guides]('+SITE+'/services) | [About Ecosystem]('+SITE+'/about)\n'+contactMarkdown;
 }
 return null;
}
export function prefersMarkdown(accept:string|null){
 // Support explicit preference only, preserving default and wildcard HTML negotiation.
 const ranges=(accept??'').split(',').map(x=>{const [media,...args]=x.trim().toLowerCase().split(';');const q=args.map(a=>a.trim()).find(a=>a.startsWith('q='));const weight=q===undefined?1:Number(q.slice(2));return {media:media.trim(),q:Number.isFinite(weight)&&weight>=0&&weight<=1?weight:0};});
 const md=ranges.find(x=>x.media==='text/markdown')?.q??0;
 const html=ranges.find(x=>x.media==='text/html')?.q??ranges.find(x=>x.media==='text/*')?.q??ranges.find(x=>x.media==='*/*')?.q??0;
 return md>0 && md>=html;
}
