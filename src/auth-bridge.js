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
 window.addEventListener('DOMContentLoaded',()=>{
  window.logout=async()=>{const response=await fetch('/auth/logout',{method:'POST'});if(response.ok)location.assign('/login');};
  const nav=document.createElement('div');nav.style.cssText='padding:10px;background:#152238;color:white';
  const security=document.createElement('a');security.href='/local/security';security.textContent='账户与订阅令牌';security.style.color='white';
  const exit=document.createElement('button');exit.textContent='安全退出';exit.onclick=window.logout;nav.append(security,'　',exit);document.body.prepend(nav);
 });
})();
