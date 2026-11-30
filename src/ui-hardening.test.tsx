// @vitest-environment jsdom
import {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {Select} from './Select';
import {WindowControls} from './WindowControls';
const native=vi.hoisted(()=>({close:vi.fn(),minimize:vi.fn(),isFullscreen:vi.fn(),setFullscreen:vi.fn(),get:vi.fn()}));
vi.mock('@tauri-apps/api/window',()=>({getCurrentWindow:native.get}));
let container:HTMLDivElement,root:Root;
beforeEach(()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 container=document.createElement('div');document.body.append(container);root=createRoot(container);
 vi.resetAllMocks();native.get.mockReturnValue(native);
 Element.prototype.scrollIntoView=vi.fn();
});
afterEach(()=>{act(()=>root.unmount());container.remove();});
function render(element:React.ReactNode){act(()=>root.render(element));}
describe('themed dropdown contracts',()=>{
 it('preserves an imported value absent from conventional options',()=>{
  render(<label>Status<Select value="proposed"><option value="active">Active</option></Select></label>);
  const trigger=container.querySelector('[role=combobox]')!;
  expect(trigger.textContent).toContain('proposed');
  expect((trigger as HTMLButtonElement).labels?.[0].textContent).toContain('Status');
 });
 it('updates controlled values without stale local labels',()=>{
  const field=(value:string)=><Select value={value}><option value="">All</option><option value="supports">Support</option></Select>;
  render(field(''));expect(container.textContent).toContain('All');
  render(field('supports'));expect(container.textContent).toContain('Support');
 });
 it('opens by keyboard and keeps Escape inside the popup',async()=>{
  const change=vi.fn(),escape=vi.fn();window.addEventListener('keydown',escape);
  try {
   render(<Select value="a" onChange={change}><option value="a">Alpha</option><option value="b">Beta</option></Select>);
   const trigger=container.querySelector('button')!;
   await act(async()=>{trigger.focus();trigger.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));});
   expect(document.querySelector('[role=listbox]')).not.toBeNull();
   escape.mockClear();
   await act(async()=>document.activeElement?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
   expect(document.querySelector('[role=listbox]')).toBeNull();expect(escape).not.toHaveBeenCalled();
  } finally {window.removeEventListener('keydown',escape);}
 });
});
describe('window operations',()=>{
 it('serializes fullscreen requests while native state is pending',async()=>{
  let resolve!:(value:boolean)=>void;native.isFullscreen.mockReturnValue(new Promise<boolean>(r=>resolve=r));
  render(<WindowControls/>);const button=container.querySelector('[aria-label="Toggle full screen"]') as HTMLButtonElement;
  act(()=>{button.click();button.click();});expect(native.isFullscreen).toHaveBeenCalledTimes(1);expect(button.disabled).toBe(true);
  await act(async()=>{resolve(false);});expect(native.setFullscreen).toHaveBeenCalledWith(true);expect(button.disabled).toBe(false);
 });
 it('reports synchronous bridge failures and permits retry',async()=>{
  native.get.mockImplementationOnce(()=>{throw new Error('bridge unavailable');});const notice=vi.fn();window.addEventListener('digidex-notice',notice);
  try {render(<WindowControls/>);const close=container.querySelector('[aria-label="Close window"]') as HTMLButtonElement;
   await act(async()=>close.click());expect(notice).toHaveBeenCalledOnce();expect(close.disabled).toBe(false);
   await act(async()=>close.click());expect(native.close).toHaveBeenCalledOnce();
  } finally {window.removeEventListener('digidex-notice',notice);}
 });
 it('routes minimize and fullscreen exit to native operations',async()=>{
  native.isFullscreen.mockResolvedValue(true);render(<WindowControls/>);
  await act(async()=>(container.querySelector('[aria-label="Minimize window"]') as HTMLButtonElement).click());
  await act(async()=>(container.querySelector('[aria-label="Toggle full screen"]') as HTMLButtonElement).click());
  expect(native.minimize).toHaveBeenCalledOnce();expect(native.setFullscreen).toHaveBeenCalledWith(false);
 });
});
it('uses the first enabled option when an uncontrolled dropdown has no default',()=>{
 render(<Select><option disabled value="disabled">Unavailable</option><option value="first">First choice</option></Select>);
 expect(container.querySelector('[role=combobox]')!.textContent).toContain('First choice');
});
