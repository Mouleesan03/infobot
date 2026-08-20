function privateIpv4(hostname:string){
  const parts=hostname.split(".").map(Number);if(parts.length!==4||parts.some((part)=>!Number.isInteger(part)||part<0||part>255))return false;
  return parts[0]===10||parts[0]===127||parts[0]===0||(parts[0]===169&&parts[1]===254)||(parts[0]===172&&parts[1]>=16&&parts[1]<=31)||(parts[0]===192&&parts[1]===168);
}

export function isSafePublicHttpsUrl(value:string){
  try{const url=new URL(value);const host=url.hostname.toLowerCase();return url.protocol==="https:"&&!url.username&&!url.password&&(!url.port||url.port==="443")&&host!=="localhost"&&!host.endsWith(".localhost")&&!host.endsWith(".local")&&!host.endsWith(".internal")&&!privateIpv4(host)&&host!=="::1"&&!host.startsWith("fe80:")&&!host.startsWith("fc")&&!host.startsWith("fd")}catch{return false}
}
