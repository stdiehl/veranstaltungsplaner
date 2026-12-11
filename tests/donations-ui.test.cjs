const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { webcrypto } = require("node:crypto");
const { JSDOM } = require("jsdom");

const root = join(__dirname,"..");
const event = { id:"event",name:"Markt",slug:"markt",description:"",registration_open:true };
const day = { id:"day",date:"2026-12-12",label:"",shifts:[] };
const donation = {
  id:"donation",event_day_id:"day",name:"Kuchen",description:"Bitte geschnitten",
  date:day.date,start_time:"09:00:00",end_time:"10:00:00",capacity:2,
  registration_open:true,count:0,donors:[],pledges:[]
};

function page(file,url,rpc) {
  const dom = new JSDOM(readFileSync(join(root,file),"utf8"), { url,runScripts:"outside-only" });
  const window = dom.window;
  Object.defineProperty(window,"crypto",{value:webcrypto});
  window.TextEncoder = TextEncoder;
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  window.AppSupabase = { configured:true,client:{rpc} };
  window.AdminAuth = { requireAdmin:async () => ({}) };
  window.eval(readFileSync(join(root,"js","utils.js"),"utf8"));
  return dom;
}
async function waitFor(predicate) {
  for (let i=0; i<100; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve,5));
  }
  assert.fail("UI update timed out");
}

test("day and shift editors prefill values, submit changes and show validation conflicts", async () => {
  const calls = [];
  const shift = {id:"shift",name:"Verkauf",start_time:"09:00:00",end_time:"10:00:00",
    capacity:3,count:2,active:true,registration_open:true,sort_order:2};
  let conflict = false;
  const dom = page("admin.html","https://example.test/admin.html",async (name,params) => {
    calls.push({name,params});
    return {data:name==="admin_list_events"?[event]:name==="admin_get_event_details"?
      {event,days:[{...day,label:"Samstag",sort_order:1,shifts:[shift]}]}:
      name==="admin_list_registrations" || name==="admin_list_donations"?[]:"id",
      error:conflict?{message:name==="admin_upsert_day"?"DAY_DATE_EXISTS":"CAPACITY_BELOW_REGISTRATIONS"}:null};
  });
  try {
    const w=dom.window;
    await w.eval(readFileSync(join(root,"js","admin.js"),"utf8"));
    w.document.querySelector(".edit-day").click();
    const dayForm=w.document.querySelector("#day-form");
    assert.equal(dayForm.elements.date.value,"2026-12-12");
    assert.equal(dayForm.elements.label.value,"Samstag");
    dayForm.elements.date.value="2026-12-13";
    dayForm.elements.label.value="Sonntag";
    dayForm.dispatchEvent(new w.Event("submit",{cancelable:true}));
    await waitFor(()=>!w.document.querySelector("#day-dialog").open);
    assert.equal(calls.find(call=>call.name==="admin_upsert_day").params.p_id,"day");
    assert.equal(calls.find(call=>call.name==="admin_upsert_day").params.p_date,"2026-12-13");
    await waitFor(()=>w.document.querySelector(".edit-shift"));
    w.document.querySelector(".edit-shift").click();
    const form=w.document.querySelector("#shift-form");
    assert.equal(form.elements.name.value,"Verkauf");
    assert.equal(form.elements.start_time.value,"09:00");
    assert.equal(form.elements.capacity.value,"3");
    form.elements.name.value="Verkauf neu";
    form.elements.active.checked=false;
    form.elements.registration_open.checked=false;
    form.elements.end_time.value="08:00";
    form.dispatchEvent(new w.Event("submit",{cancelable:true}));
    assert.match(w.document.querySelector("#shift-error").textContent,/nach dem Beginn/);
    assert.equal(calls.some(call=>call.name==="admin_upsert_shift"),false);
    form.elements.end_time.value="11:00";
    form.dispatchEvent(new w.Event("submit",{cancelable:true}));
    await waitFor(()=>!w.document.querySelector("#shift-dialog").open);
    const saved=calls.find(call=>call.name==="admin_upsert_shift").params;
    assert.equal(saved.p_id,"shift");
    assert.equal(saved.p_name,"Verkauf neu");
    assert.equal(saved.p_active,false);
    assert.equal(saved.p_registration_open,false);
    await waitFor(()=>w.document.querySelector(".edit-shift"));
    w.document.querySelector(".edit-shift").click();
    conflict=true;
    form.elements.capacity.value="1";
    form.dispatchEvent(new w.Event("submit",{cancelable:true}));
    await waitFor(()=>w.document.querySelector("#shift-error").textContent);
    assert.match(w.document.querySelector("#shift-error").textContent,/nicht kleiner/);
    assert.equal(w.document.querySelector("#shift-dialog").open,true);
    w.document.querySelector("#shift-close").click();
    w.document.querySelector(".edit-day").click();
    dayForm.dispatchEvent(new w.Event("submit",{cancelable:true}));
    await waitFor(()=>w.document.querySelector("#day-error").textContent);
    assert.match(w.document.querySelector("#day-error").textContent,/bereits einen Tag/);
  } finally {dom.window.close();}
});

test("days, day selectors and donations show earliest date first, including after date edits", async () => {
  const days = [
    {...day,id:"old",date:"2026-01-02",label:"Alter Tag",sort_order:0},
    {...day,id:"new",date:"2027-01-01",label:"Neuer Tag",sort_order:99},
    {...day,id:"middle",date:"2026-12-31",label:"Mittlerer Tag",sort_order:1}
  ];
  const offers = days.map(item => ({...donation,id:item.id,event_day_id:item.id,date:item.date,name:item.label}));
  const rpc = async (name,params) => {
    if (name==="admin_upsert_day") {
      days.find(item=>item.id===params.p_id).date=params.p_date;
      return {data:params.p_id,error:null};
    }
    return {data:name==="admin_list_events"?[event]:
      name==="get_public_event" || name==="admin_get_event_details"?{event,days:structuredClone(days)}:
      name==="admin_list_donations"?offers:name==="get_public_donations"?[]:[],error:null};
  };
  const publicPage=page("index.html","https://example.test/?event=markt",rpc);
  const adminPage=page("admin.html","https://example.test/admin.html",rpc);
  try {
    const w=publicPage.window;
    await w.eval(readFileSync(join(root,"js","app.js"),"utf8"));
    const headings=[...w.document.querySelectorAll(".day h2")].map(node=>node.textContent);
    assert.match(headings[0],/Alter Tag/);
    assert.match(headings[1],/Mittlerer Tag/);
    assert.match(headings[2],/Neuer Tag/);
    const a=adminPage.window;
    await a.eval(readFileSync(join(root,"js","admin.js"),"utf8"));
    assert.deepEqual([...a.document.querySelectorAll(".edit-day")].map(node=>node.dataset.id),["old","middle","new"]);
    a.document.querySelector(".add-donation").click();
    assert.deepEqual([...a.document.querySelector("#donation-form").elements.event_day_id.options].map(option=>option.value),
      ["old","middle","new"]);
    a.document.querySelector("#donation-close").click();
    assert.deepEqual([...a.document.querySelectorAll(".edit-donation")].map(node=>node.dataset.id),["old","middle","new"]);
    a.document.querySelector('.edit-day[data-id="old"]').click();
    const form=a.document.querySelector("#day-form");
    form.elements.date.value="2028-01-01";
    form.dispatchEvent(new a.Event("submit",{cancelable:true}));
    await waitFor(()=>a.document.querySelector(".edit-day").dataset.id==="middle");
    assert.deepEqual([...a.document.querySelectorAll(".edit-day")].map(node=>node.dataset.id),["middle","new","old"]);
  } finally {publicPage.window.close();adminPage.window.close();}
});

test("event creation explains reserved slugs, keeps inputs and allows retry with a new slug", async () => {
  const created=[];
  const dom=page("admin.html","https://example.test/admin.html",async (name,params) => {
    if (name==="admin_upsert_event") {
      if (params.p_slug==="reserved") return {data:null,error:{code:"23505",message:"duplicate key value violates unique constraint"}};
      created.push({...event,slug:params.p_slug});
      return {data:event.id,error:null};
    }
    return {data:name==="admin_list_events"?created:
      name==="admin_get_event_details"?{event:created[0],days:[]}:[],error:null};
  });
  try {
    const w=dom.window;
    await w.eval(readFileSync(join(root,"js","admin.js"),"utf8"));
    w.document.querySelector("#new-event").click();
    const form=w.document.querySelector("#event-form");
    form.elements.name.value="Sommerfest";
    form.elements.slug.value="reserved";
    form.dispatchEvent(new w.Event("submit",{cancelable:true}));
    await waitFor(()=>w.document.querySelector("#event-error").textContent);
    assert.match(w.document.querySelector("#event-error").textContent,/gelöschten Veranstaltung/);
    assert.equal(w.document.querySelector("#event-dialog").open,true);
    assert.equal(form.elements.name.value,"Sommerfest");
    assert.equal(form.querySelector("[type=submit]").disabled,false);
    form.elements.slug.value="sommerfest-2027";
    form.dispatchEvent(new w.Event("submit",{cancelable:true}));
    await waitFor(()=>!w.document.querySelector("#event-dialog").open);
    assert.equal(created.length,1);
    assert.equal(created[0].slug,"sommerfest-2027");
    assert.equal(w.document.querySelector("#event-error").textContent,"");
  } finally {dom.window.close();}
});

test("public donations are displayed, names escaped, and each pledge gets a donation-specific link", async () => {
  const calls = [];
  const dom = page("index.html","https://example.test/?event=markt",async (name,params) => {
    calls.push({name,params});
    return { data:name === "get_public_event" ? {event,days:[day]} :
      name === "get_public_donations" ? [{...donation,donors:[{first_name:"<script>",last_name:"Test",item_description:"Apfel"}]}] : "pledge",error:null };
  });
  try {
    const w = dom.window;
    await w.eval(readFileSync(join(root,"js","app.js"),"utf8"));
    assert.match(w.document.querySelector("#event").textContent,/Spenden gesucht/);
    assert.equal(w.document.querySelector("#event script"),null);
    w.document.querySelector("[data-donation-id]").click();
    const form = w.document.querySelector("#registration-form");
    form.elements.first_name.value="Anna";
    form.elements.last_name.value="Test";
    form.elements.item_description.value="Apfelkuchen";
    form.dispatchEvent(new w.Event("submit",{cancelable:true}));
    await waitFor(() => w.document.querySelector("#success-dialog").open);
    const call = calls.find(call => call.name === "register_donation");
    assert.equal(call.params.p_item_description,"Apfelkuchen");
    assert.equal(call.params.p_request_id,"donation");
    assert.match(call.params.p_cancel_token_hash,/^[a-f0-9]{64}$/);
    const link = new URL(w.document.querySelector("#cancel-link").value);
    assert.equal(link.search,"");
    const fragment = new URLSearchParams(link.hash.slice(1));
    assert.equal(fragment.get("kind"),"donation");
    assert.match(fragment.get("token"),/^[A-Za-z0-9_-]{43}$/);
  } finally { dom.window.close(); }
});

test("full offers cannot be selected and a last-place conflict is visible inside the dialog", async () => {
  let full = true;
  const dom = page("index.html","https://example.test/?event=markt",async name => ({
    data:name === "get_public_event" ? {event,days:[day]} :
      name === "get_public_donations" ? [{...donation,count:full?2:0}] : null,
    error:name === "register_donation" ? {message:"DONATION_FULL"} : null
  }));
  try {
    const w = dom.window;
    await w.eval(readFileSync(join(root,"js","app.js"),"utf8"));
    assert.equal(w.document.querySelector("[data-donation-id]").disabled,true);
    full = false;
    await w.eval(readFileSync(join(root,"js","app.js"),"utf8"));
    w.document.querySelector("[data-donation-id]").click();
    const form = w.document.querySelector("#registration-form");
    form.elements.first_name.value="Anna";
    form.elements.last_name.value="Test";
    form.elements.item_description.value="Kuchen";
    form.dispatchEvent(new w.Event("submit",{cancelable:true}));
    await waitFor(() => w.document.querySelector("#registration-error").textContent);
    assert.match(w.document.querySelector("#registration-error").textContent,/alle benötigten Spenden/);
    assert.equal(w.document.querySelector("#success-dialog").open,false);
  } finally { dom.window.close(); }
});

test("donation cancellation only deletes after explicit confirmation; old helper links keep their RPCs", async () => {
  for (const kind of ["donation","helper"]) {
    const calls = [];
    const dom = page("cancel.html",`https://example.test/cancel.html#token=${"a".repeat(43)}${kind==="donation"?"&kind=donation":""}`,
      async name => {
        calls.push(name);
        return {data:{event_name:"Markt",date:day.date,shift_name:"Kuchen",item_description:"Apfelkuchen",start_time:"09:00",end_time:"10:00"},error:null};
      });

    try {
      const w = dom.window;
      await w.eval(readFileSync(join(root,"js","cancellation.js"),"utf8"));
      assert.deepEqual(calls,[kind==="donation"?"get_donation_cancellation_details":"get_cancellation_details"]);
      w.document.querySelector("#cancel-confirm").click();
      await waitFor(() => w.document.querySelector("#cancellation").textContent.includes("gelöscht"));
      assert.equal(calls[1],kind==="donation"?"cancel_donation":"cancel_registration");
    } finally { dom.window.close(); }
  }
});

test("switching from donation to helper registration hides the item input and uses the helper RPC", async () => {
  const calls=[];
  const shift={id:"shift",name:"Verkauf",start_time:"10:00",end_time:"11:00",
    capacity:2,count:0,active:true,registration_open:true,helpers:[]};
  const dom=page("index.html","https://example.test/?event=markt",async (name,params) => {
    calls.push({name,params});
    return {data:name==="get_public_event"?{event,days:[{...day,shifts:[shift]}]}:
      name==="get_public_donations"?[donation]:"registration",error:null};
  });
  try {
    const w=dom.window;
    await w.eval(readFileSync(join(root,"js","app.js"),"utf8"));
    w.document.querySelector("[data-donation-id]").click();
    w.document.querySelector("#registration-close").click();
    w.document.querySelector("[data-shift-id]").click();
    const form=w.document.querySelector("#registration-form");
    assert.equal(form.elements.item_description.disabled,true);
    assert.equal(form.elements.item_description.required,false);
    form.elements.first_name.value="Anna";
    form.elements.last_name.value="Test";
    form.dispatchEvent(new w.Event("submit",{cancelable:true}));
    await waitFor(() => w.document.querySelector("#success-dialog").open);
    assert.equal(calls.find(call=>call.name==="register_for_shift").params.p_shift_id,"shift");
    assert.equal(calls.some(call=>call.name==="register_donation"),false);
    const link=new URL(w.document.querySelector("#cancel-link").value);
    assert.equal(new URLSearchParams(link.hash.slice(1)).has("kind"),false);
  } finally {dom.window.close();}
});

test("missing donation migration stays visible in the admin status", async () => {
  const dom=page("admin.html","https://example.test/admin.html",async name => ({
    data:name==="admin_list_events"?[event]:name==="admin_get_event_details"?{event,days:[day]}:[],
    error:name==="admin_list_donations"?{code:"PGRST202",message:"Function not found"}:null
  }));
  try {
    await dom.window.eval(readFileSync(join(root,"js","admin.js"),"utf8"));
    const status=dom.window.document.querySelector("#admin-status");
    assert.equal(status.hidden,false);
    assert.match(status.textContent,/Supabase-Migrationen/);
  } finally {dom.window.close();}
});

test("admin donation input saves description, quantity and day/time and reports capacity conflicts", async () => {
  const calls = [];
  let conflict = false;
  const dom = page("admin.html","https://example.test/admin.html",async (name,params) => {
    calls.push({name,params});
    return {data:name==="admin_list_events"?[event]:name==="admin_get_event_details"?{event,days:[day]}:
      name==="admin_list_registrations"?[]:name==="admin_list_donations"?[donation]:"donation",
      error:conflict && name==="admin_upsert_donation"?{message:"CAPACITY_BELOW_REGISTRATIONS"}:null};
  });
  try {
    const w=dom.window;
    await w.eval(readFileSync(join(root,"js","admin.js"),"utf8"));
    w.document.querySelector(".add-donation").click();
    const form=w.document.querySelector("#donation-form");
    form.elements.name.value="Kuchen";
    form.elements.description.value="Bitte geschnitten";
    form.elements.capacity.value="3";
    form.elements.start_time.value="09:00";
    form.elements.end_time.value="10:00";
    form.dispatchEvent(new w.Event("submit",{cancelable:true}));
    await waitFor(() => !w.document.querySelector("#donation-dialog").open);
    const call=calls.find(call=>call.name==="admin_upsert_donation");
    assert.equal(call.params.p_capacity,3);
    assert.equal(call.params.p_day_id,"day");
    assert.equal(call.params.p_description,"Bitte geschnitten");
    assert.equal(call.params.p_start,"09:00");
    await waitFor(() => w.document.querySelector(".edit-donation"));
    w.document.querySelector(".edit-donation").click();
    conflict=true;
    form.elements.capacity.value="1";
    form.dispatchEvent(new w.Event("submit",{cancelable:true}));
    await waitFor(() => w.document.querySelector("#donation-error").textContent);
    assert.match(w.document.querySelector("#donation-error").textContent,/nicht kleiner/);
    assert.equal(w.document.querySelector("#donation-dialog").open,true);
  } finally { dom.window.close(); }
});
