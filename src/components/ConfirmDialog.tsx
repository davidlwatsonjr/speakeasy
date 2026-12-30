import {useId,useLayoutEffect,useRef} from 'react';
import {X} from 'lucide-react';
import {showBackDialog} from '../modal-history.js';
import {useBackdropDismiss} from './dialog-dismiss';

/** Rendered in place, not in a portal, so the accessibility theme classes on the app root still apply. */
export function ConfirmDialog({title,message,confirmLabel,destructive=true,onConfirm,onCancel}:{
  title:string;message:string;confirmLabel:string;destructive?:boolean;onConfirm:()=>void;onCancel:()=>void;
}){
  const dialog=useRef<HTMLDialogElement>(null);
  const cancel=useRef<HTMLButtonElement>(null);
  const heading=useId();
  const detail=useId();
  const backdrop=useBackdropDismiss(onCancel);
  // Close before React removes the element, or the browser cannot restore focus.
  useLayoutEffect(()=>{
    const element=dialog.current!;
    showBackDialog(element);
    cancel.current?.focus({preventScroll:true});
    return()=>element.close();
  },[]);
  // React bubbles cancel to an enclosing dialog, which must stay open.
  return <dialog ref={dialog} className="modal" aria-labelledby={heading} aria-describedby={detail}
    onCancel={event=>{event.preventDefault();event.stopPropagation();onCancel();}} {...backdrop}>
    <div className="modal-top"><h2 id={heading}>{title}</h2>
      <button className="icon-button" type="button" aria-label="Close confirmation" onClick={onCancel}><X size={20}/></button></div>
    <div className="modal-scroll"><p id={detail}>{message}</p></div>
    <div className="modal-actions">
      <button type="button" className="secondary-action" ref={cancel} onClick={onCancel}>Cancel</button>
      <button type="button" className={destructive?'danger-button':'primary-action'} onClick={onConfirm}>{confirmLabel}</button>
    </div>
  </dialog>;
}
