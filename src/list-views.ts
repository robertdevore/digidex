import {z} from 'zod';
const viewSchema=z.object({workspace:z.string(),kind:z.string(),query:z.string(),columns:z.array(z.string())}).passthrough();
export type ListView=z.infer<typeof viewSchema>;
const catalogSchema=z.record(z.string(),viewSchema).superRefine((views,ctx)=>{
 for(const [key,view] of Object.entries(views)) {
  const prefix=view.workspace+':';
  if(!key.startsWith(prefix)||!key.slice(prefix.length).trim())ctx.addIssue({code:'custom',path:[key],message:'Invalid workspace/name key for list view'});
 }
});
export function readListViews(storage:Pick<Storage,'getItem'>):Record<string,ListView> {
 return catalogSchema.parse(JSON.parse(storage.getItem('list_views')??'{}'));
}
/** Read before merging; never replace an unreadable catalog or report a failed write as saved. */
export function saveListView(storage:Pick<Storage,'getItem'|'setItem'>,name:string,view:ListView):Record<string,ListView> {
 const trimmed=name.trim();if(!trimmed)throw new Error('Name this list view first.');
 const current=readListViews(storage),key=view.workspace+':'+trimmed;
 const previous=Object.hasOwn(current,key)?current[key]:undefined;
 if(previous&&previous.workspace!==view.workspace)throw new Error('This name collides with a view in another workspace. Choose another name.');
 const next={...current,[key]:{...previous,...viewSchema.parse(view)}};
 storage.setItem('list_views',JSON.stringify(next));return next;
}
