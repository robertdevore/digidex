import { describe, it, expect } from "vitest";
import { blank, recordSchema, parseField, historyLabel, savedViewsSchema } from "./contracts";
describe("boundary contracts", () => {
  it("rejects malformed records", () => {
    expect(() =>
      recordSchema.parse({ ...blank("person", "test"), confidence: 101 }),
    ).toThrow();
  });
  it("parses dependency and score input without evaluation", () => {
    expect(parseField("dependencies", "one\ntwo")).toEqual(["one", "two"]);
    expect(parseField("weights", '{"fit":2}')).toEqual({ fit: 2 });
    expect(() => parseField("weights", "process.exit()")).toThrow();
  });
  it("keeps imported notes inert", () => {
    const r = {
      ...blank("source", "test"),
      name: "Untrusted",
      notes: "<script>alert(1)</script>",
    };
    expect(recordSchema.parse(r).notes).toBe(r.notes);
  });
});


it("rejects malformed saved graph view transforms before rendering", async () => {
  const {savedViewsSchema}=await import("./contracts");
  expect(()=>savedViewsSchema.parse([{name:"Broken",start:"record"}])).toThrow();
  const valid={name:"Graph",workspace:"default",start:"a",target:"",depth:2,verified:false,directed:false,type:"",confidence:0,relation:"",date:"",exclude:"",view:{x:0,y:0,scale:1}};
  expect(savedViewsSchema.parse([valid])).toEqual([valid]);
  expect(()=>savedViewsSchema.parse([{...valid,view:{x:0,y:0,scale:0}}])).toThrow();
});

it("labels partial and bounded history using stored revisions", () => {
  expect([{after:{revision:202}}, {after:{revision:201}}].map(historyLabel)).toEqual(["Revision 202", "Revision 201"]);
  expect(historyLabel({after:{revision:2}})).toBe("Revision 2");
  expect(historyLabel({after:null})).toBe("History event");
});

it('rejects ambiguous duplicate graph views without rejecting names shared across workspaces',()=>{
 const view={name:'Same',workspace:'one',start:'a',target:'',depth:1,verified:false,directed:false,type:'',confidence:0,relation:'',date:'',exclude:'',view:{x:0,y:0,scale:1}};
 expect(savedViewsSchema.safeParse([view,view]).success).toBe(false);
 expect(savedViewsSchema.safeParse([view,{...view,workspace:'two'}]).success).toBe(true);
});
