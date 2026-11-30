import { describe, expect, it } from "vitest";
import { latestRequest } from "./latest-request";
function deferred<T>() {
  let resolve!: (value:T)=>void; let reject!: (reason:unknown)=>void;
  const promise = new Promise<T>((yes,no)=>{resolve=yes;reject=no;});
  return {promise,resolve,reject};
}
describe("view request ordering",()=>{
  it("keeps newer results when older selection completes last",async()=>{
    const gate=latestRequest(), old=deferred<string>(), next=deferred<string>();
    const values:string[]=[], errors:unknown[]=[];
    const a=gate.run(()=>old.promise,v=>values.push(v),e=>errors.push(e));
    const b=gate.run(()=>next.promise,v=>values.push(v),e=>errors.push(e));
    next.resolve("current workspace");await b;old.resolve("previous workspace");await a;
    expect(values).toEqual(["current workspace"]);expect(errors).toEqual([]);
  });
  it("invalidates responses and errors on unmount or workspace change",async()=>{
    const gate=latestRequest(), old=deferred<string>();const values:unknown[]=[];
    const pending=gate.run(()=>old.promise,v=>values.push(v),e=>values.push(e));
    gate.invalidate();old.reject(new Error("obsolete"));await pending;expect(values).toEqual([]);
    await gate.run(()=>Promise.reject(new Error("current")),v=>values.push(v),e=>values.push(e));
    expect(values).toHaveLength(1);expect(String(values[0])).toContain("current");
  });
});
