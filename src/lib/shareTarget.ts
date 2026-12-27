// The share token is an opaque one-use key. Text is never included in a URL.
export function shareToken(search:string):string|null{
  const token=new URLSearchParams(search).get('share');
  return token&&/^[a-f0-9-]{36}$/.test(token)?token:null;
}
export async function consumeShare(token:string):Promise<string>{
  const response=await fetch('/share-inbox/'+token,{method:'POST',cache:'no-store'});
  if(!response.ok)throw new Error('Shared text is no longer available.');
  return (await response.text()).slice(0,120);
}
