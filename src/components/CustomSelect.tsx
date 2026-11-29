import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import './custom-select.css';

export interface DropdownOption {value:string; label:string}
interface BaseProps {label:string; options:readonly DropdownOption[]; disabled?:boolean; className?:string}
type Props = BaseProps & (
  {multiple:true; value:readonly string[]; onChange:(next:string[])=>void; allLabel?:string} |
  {multiple?:false; value:string; onChange:(next:string)=>void; allLabel?:never}
);

/** Button + listbox rather than a native select; works with mouse, touch, keyboard and older browsers. */
export function CustomSelect(props:Props) {
  const {label,options,disabled=false,className=''}=props;
  const multiple=props.multiple===true;
  const selected=multiple ? props.value as readonly string[] : [props.value as string];
  const [open,setOpen]=useState(false);
  const [focused,setFocused]=useState(0);
  const id=useId(), root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
  const entries=useRef<(HTMLButtonElement|null)[]>([]);
  const allSelected=multiple && options.every(o=>selected.includes(o.value));
  const allLabel=multiple ? (props.allLabel||'All') : '';
  const current=multiple
    ? (allSelected ? allLabel : options.filter(o=>selected.includes(o.value)).map(o=>o.label).join(' + '))
    : options.find(o=>o.value===selected[0])?.label || options[0]?.label || '';
  const choices=multiple ? [{value:'__all__',label:allLabel},...options] : [...options];
  useEffect(()=>{
    function outside(e:MouseEvent){if(root.current && !root.current.contains(e.target as Node))setOpen(false);}
    document.addEventListener('mousedown',outside);
    return()=>document.removeEventListener('mousedown',outside);
  },[]);
  useEffect(()=>{
    if(open){
      const index=multiple&&allSelected ? 0 : choices.findIndex(o=>selected.includes(o.value));
      const next=Math.max(0,index);
      setFocused(next);
      const frame=requestAnimationFrame(()=>entries.current[next]?.focus());
      return()=>cancelAnimationFrame(frame);
    }
  // Only opening should focus a new option; changing a checkbox-like option retains focus.
  },[open]);
  function choose(value:string){
    if(multiple){
      const next=value==='__all__' ? options.map(o=>o.value)
        : selected.includes(value) ? selected.filter(v=>v!==value) : [...selected,value];
      // At least one communication system must remain active.
      if(next.length)props.onChange(options.filter(o=>next.includes(o.value)).map(o=>o.value));
    }else{
      props.onChange(value);setOpen(false);trigger.current?.focus();
    }
  }
  function onKeys(e:KeyboardEvent<HTMLDivElement>){
    if(disabled)return;
    if(e.key==='Escape' && open){e.preventDefault();setOpen(false);trigger.current?.focus();return;}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'||e.key==='Home'||e.key==='End'){
      e.preventDefault();
      if(!open){setOpen(true);return;}
      const next=e.key==='Home'?0:e.key==='End'?choices.length-1:
        (focused+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length;
      setFocused(next);entries.current[next]?.focus();
    }
  }
  return <div ref={root} className={'custom-select '+className}
    onKeyDown={onKeys} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false);}}>
    <button ref={trigger} type="button" className="custom-select__trigger" disabled={disabled}
      aria-label={label+': '+current} aria-haspopup="listbox" aria-expanded={open} aria-controls={id}
      onClick={()=>setOpen(v=>!v)}>
      <span className="custom-select__text"><span className="custom-select__label">{label}</span>
        <span className="custom-select__value">{current}</span></span>
      <span className={'custom-select__chevron'+(open?' is-open':'')} aria-hidden="true">⌄</span>
    </button>
    {open && <div className="custom-select__menu">
      <div id={id} role="listbox" aria-label={label} aria-multiselectable={multiple||undefined}
        className="custom-select__options">
        {choices.map((o,i)=>{
          const checked=o.value==='__all__'?allSelected:selected.includes(o.value);
          return <button key={o.value} ref={el=>{entries.current[i]=el;}} type="button" role="option"
            tabIndex={focused===i?0:-1} aria-selected={checked}
            className={'custom-select__option'+(checked?' is-selected':'')}
            onFocus={()=>setFocused(i)} onClick={()=>choose(o.value)}>
            <span className="custom-select__check" aria-hidden="true">{checked?'✓':''}</span>
            <span>{o.label}</span>
          </button>;
        })}
      </div>
      {multiple&&<button className="custom-select__done" type="button"
        onClick={()=>{setOpen(false);trigger.current?.focus();}}>Done</button>}
    </div>}
  </div>;
}
