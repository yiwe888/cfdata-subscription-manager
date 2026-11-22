/* Local Node adapter only; the upstream Worker is unchanged. */
(()=>{
 const original=window.fetch.bind(window);
 const session=original('/auth/session',{credentials:'same-origin'}).then(async r=>{if(!r.ok){location.assign('/login');throw Error('请重新登录');}return r.json();});
 window.fetch=async(input,options)=>{
  let request=new Request(input instanceof Request?input:new URL(input,location.href),options);
  if(new URL(request.url).origin!==location.origin)return original(request);
  if(new URL(request.url).pathname==='/admin/init')request=new Request(request,{method:'POST'});
  const current=await session;
  if(!['GET','HEAD'].includes(request.method))request.headers.set('X-CSRF-Token',current.csrf);
  const response=await original(request);if(response.status===401)location.assign('/login');return response;
 };
 window.addEventListener('DOMContentLoaded',async()=>{
  const current=await session;
  const css=document.createElement('link');css.rel='stylesheet';css.href='/local/manager.css';document.head.append(css);document.body.classList.add('etm-managed');
  window.logout=async()=>{const response=await fetch('/auth/logout',{method:'POST'});if(response.ok)location.assign('/login');};
  // The upstream page has its own logout button; local passwordless mode has no session to exit.
  if(current.passwordless)for(const button of document.querySelectorAll('button[onclick="logout()"]'))button.hidden=true;
  const nav=document.createElement('nav');nav.className='etm-nav';nav.setAttribute('aria-label','平台导航');
  for(const [href,label] of [['/local/overview','EdgeTunnel Manager'],['/local/overview','概览'],['/admin','节点与订阅'],['/local/cfdata','自动优选'],['/local/cfdata#task-history','任务记录'],['/local/security','订阅访问'],['/local/system','版本与维护']]){
   const link=document.createElement('a');link.href=href;link.textContent=label;if(location.pathname+location.hash===href&&label!=='EdgeTunnel Manager')link.setAttribute('aria-current','page');nav.append(link);
  }
  if(!current.passwordless){const exit=document.createElement('button');exit.textContent='退出登录';exit.onclick=window.logout;nav.append(exit);}document.body.prepend(nav);
 });
})();
