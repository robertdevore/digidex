import { Children, isValidElement, useState, type ReactNode } from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { IconCheck, IconChevronDown, IconChevronUp } from "@tabler/icons-react";

type Props = {children:ReactNode; value?:string|number; defaultValue?:string|number; disabled?:boolean; className?:string; 'aria-label'?:string; onChange?:(event:{target:{value:string}})=>void};
// Preserve the existing option contracts while rendering a themed, accessible popup.
export function Select({children,value,defaultValue,disabled,className,onChange,...aria}:Props) {
  const [local,setLocal]=useState<string|undefined>(defaultValue===undefined?undefined:String(defaultValue));
  const options:{value:string;label:ReactNode;disabled?:boolean}[]=[];
  function collect(nodes:ReactNode) { Children.forEach(nodes,node=>{
    if(!isValidElement<{value?:string|number;children?:ReactNode;disabled?:boolean}>(node))return;
    if(node.type==='option') options.push({value:String(node.props.value ?? node.props.children ?? ""),label:node.props.children,disabled:node.props.disabled});
    else collect(node.props.children);
  }); }
  collect(children);
  const selected=String(value ?? local ?? options.find(o=>!o.disabled)?.value ?? "");
  // Imported/custom statuses remain visible and unchanged until the user selects another.
  if(selected && !options.some(o=>o.value===selected)) options.push({value:selected,label:selected});
  const encode=(v:string)=>`option:${v}`;
  return <SelectPrimitive.Root value={encode(selected)} disabled={disabled} onValueChange={v=>{const next=v.slice(7);setLocal(next);onChange?.({target:{value:next}});}}>
    <SelectPrimitive.Trigger {...aria} className={`select-trigger ${className ?? ""}`}>
      <SelectPrimitive.Value /> <SelectPrimitive.Icon><IconChevronDown size={16}/></SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
    <SelectPrimitive.Portal><SelectPrimitive.Content onEscapeKeyDown={e=>e.stopPropagation()} className="select-popup" position="popper" sideOffset={4} collisionPadding={12}>
      <SelectPrimitive.ScrollUpButton className="select-scroll"><IconChevronUp size={16}/></SelectPrimitive.ScrollUpButton>
      <SelectPrimitive.Viewport>{options.map(o=><SelectPrimitive.Item key={o.value} value={encode(o.value)} disabled={o.disabled} className="select-option">
        <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText><SelectPrimitive.ItemIndicator><IconCheck size={15}/></SelectPrimitive.ItemIndicator>
      </SelectPrimitive.Item>)}</SelectPrimitive.Viewport>
      <SelectPrimitive.ScrollDownButton className="select-scroll"><IconChevronDown size={16}/></SelectPrimitive.ScrollDownButton>
    </SelectPrimitive.Content></SelectPrimitive.Portal>
  </SelectPrimitive.Root>;
}
