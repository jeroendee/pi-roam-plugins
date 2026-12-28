import { defineFacet } from "@earendil-works/pi-roam/v1";
import { Components, componentOf, useMe } from "@earendil-works/pi-roam/v1/web";
import { PersonInitial } from "@earendil-works/pi-roam/v1/web/chrome";
import { useRef, useState, useEffect, type ComponentProps } from "react";
import styles from "./avatar.module.css";

async function crop(file: File) {
  if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 10485760)
    throw Error("Kies een JPG, PNG of WebP van maximaal 10 MB.");
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const {width:w,height:h} = image;
    const d = Math.min(w,h);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    ctx.drawImage(image,(w-d)/2,(h-d)/2,d,d,0,0,256,256);
    return canvas.toDataURL("image/png");
  } finally { image.close(); }
}

function OwnAvatar({id,letter,size}:{id:string;letter:string;size:"large"|"medium"|"small"}) {
  const input = useRef<HTMLInputElement>(null);
  function read() {
    try {
      const value = localStorage.getItem(id);
      return value?.startsWith("data:image/png;base64,") ? value : null;
    } catch { return null; }
  }
  const [photo,setPhoto] = useState(read);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  useEffect(()=>{
    const sync = ()=>setPhoto(read());
    window.addEventListener("storage",sync);
    window.addEventListener("local.avatar.changed",sync);
    return ()=>{
      window.removeEventListener("storage",sync);
      window.removeEventListener("local.avatar.changed",sync);
    };
  },[id]);
  async function save(file:File|null) {
    setBusy(true);
    setError("");
    try {
      if(file) localStorage.setItem(id,await crop(file));
      else localStorage.removeItem(id);
      window.dispatchEvent(new Event("local.avatar.changed"));
    } catch(e) {
      setError(e instanceof Error && e.message.startsWith("Kies ") ? e.message :
        "Avatar niet bewaard. Controleer het bestand en de lokale opslag.");
    } finally { setBusy(false); }
  }
  const content = photo ? <img src={photo} alt="" style={{width:"100%",height:"100%",borderRadius:"50%",objectFit:"cover"}}/> : letter;
  // Smaller circles can be inside a link or button. Keep them decorative.
  if (size !== "large") {
    return <span aria-hidden className={styles.initial} data-person-initial="" data-size={size}>{content}</span>;
  }
  const label = photo ? "Avatar wijzigen" : "Avatar kiezen";
  return <span style={{position:"relative",display:"inline-flex"}}>
    <input hidden type="file" ref={input} accept="image/jpeg,image/png,image/webp"
      onChange={e=>{
        const file=e.currentTarget.files?.[0];
        e.currentTarget.value="";
        if(file) void save(file);
      }}/>
    <button type="button" title={label} aria-label={label} disabled={busy}
      className={styles.initial} data-size="large" data-person-initial=""
      style={{cursor:"pointer",padding:0,border:0,overflow:"hidden"}}
      onClick={()=>input.current?.click()}>
      {content}
    </button>
    {photo && <button type="button" title="Avatar verwijderen" aria-label="Avatar verwijderen"
      disabled={busy} onClick={()=>void save(null)}
      style={{position:"absolute",right:-4,bottom:-4,cursor:"pointer",borderRadius:"50%",background:"Canvas",color:"CanvasText",width:20,height:20,font:"16px/18px sans-serif",padding:0,border:"1px solid #999"}}>×</button>}
    {error && <span role="alert" style={{position:"absolute",top:"115%",width:230,font:"14px/18px sans-serif"}}>{error}</span>}
  </span>;
}

function Avatar({name,size="medium"}:ComponentProps<typeof PersonInitial>) {
  const me=useMe();
  const letter=Array.from(name)[0]?.toUpperCase() ?? "";
  if(me?.kind==="person" && me.name===name)
    return <OwnAvatar size={size} key={me.person} id={"local.avatar."+me.person} letter={letter}/>;
  return <span aria-hidden className={styles.initial} data-person-initial="" data-size={size}>{letter}</span>;
}

export default defineFacet((_host,self)=>{
  self.contribute(Components,[componentOf(PersonInitial,Avatar,{replaces:true})]);
});
