import { useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { IconX, IconMinus, IconArrowsDiagonal } from "@tabler/icons-react";
export function WindowControls() {
  const pending=useRef(false);
  const [busy,setBusy]=useState(false);
  async function act(action:'close'|'minimize'|'fullscreen') {
    if(pending.current)return;
    pending.current=true;setBusy(true);
    try {
      const win=getCurrentWindow();
      if(action==='fullscreen')await win.setFullscreen(!await win.isFullscreen());
      else await win[action]();
    } catch(error) {window.dispatchEvent(new CustomEvent('digidex-notice',{detail:String(error)}));}
    finally {pending.current=false;setBusy(false);}
  }
  return <div className="window-drag" data-tauri-drag-region>
    <div className="window-controls" aria-label="Window controls">
      <button disabled={busy} type="button" className="window-close" aria-label="Close window" onClick={()=>act('close')}><IconX/></button>
      <button disabled={busy} type="button" className="window-minimize" aria-label="Minimize window" onClick={()=>act('minimize')}><IconMinus/></button>
      <button disabled={busy} type="button" className="window-fullscreen" aria-label="Toggle full screen" onClick={()=>act('fullscreen')}><IconArrowsDiagonal/></button>
    </div>
  </div>;
}
