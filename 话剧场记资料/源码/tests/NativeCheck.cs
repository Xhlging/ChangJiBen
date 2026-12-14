// Load the built desktop window with an isolated data directory.
// A test server on 127.0.0.1 supplies only synthetic Chat Completions responses.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Drawing;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;

class NativeCheck
{
    static string output, endpoint, exe;
    static Form form;
    static WebView2 web;
    static Assembly app;
    static JavaScriptSerializer json = new JavaScriptSerializer();
    static BindingFlags flags=BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public;
    static int status=1;
    static Type TypeOf(string name){return app.GetType("ChangJi."+name,true);}
    [STAThread]
    static int Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        exe=args[0]; output=args[1]; endpoint=args[2];
        if(!endpoint.StartsWith("http://127.0.0.1:"))throw new Exception("Loopback test required");
        var dir=Path.Combine(output,"appdata");
        Directory.CreateDirectory(dir);
        app=Assembly.LoadFrom(exe);
        CoreWebView2Environment.SetLoaderDllFolderPath(args[3]);
        var t=TypeOf("DesktopWindow");
        form=(Form)Activator.CreateInstance(t,flags,null,new object[]{dir},null);
        web=(WebView2)t.GetField("View",flags).GetValue(form);
        form.ShowInTaskbar=false;form.Opacity=0;
        form.WindowState=FormWindowState.Normal;
        form.ClientSize=new Size(1366,768);
        form.Shown+=async(s,e)=>{
            try{
                for(int i=0;i<130 && (web.CoreWebView2==null||!web.CoreWebView2.Source.StartsWith("https://changjiben.invalid/"));i++)await Task.Delay(100);
                if(web.CoreWebView2==null)throw new Exception("WebView2 failed to launch");
                Console.WriteLine("Page: "+web.CoreWebView2.Source);
                await Wait("document.getElementById('bookTitle')?.textContent==='末班车' && document.getElementById('save')?.textContent.includes('已存')");
                await Capture("native.png");
                await Run(t,dir);
                status=0;
            }catch(Exception x){Console.WriteLine(x.ToString());}
            if(status!=0){
                if(web.CoreWebView2!=null){
                    Console.WriteLine(await Eval("document.body?.innerText.slice(-1500)"));
                    await Capture("native-failure.png");
                }
            }
            form.Close();
        };
        Application.Run(form);
        return status;
    }
    static async Task Capture(string name){
        using(var f=File.Open(Path.Combine(output,name),FileMode.Create))
            await web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
    }
    static async Task<string> Eval(string script){return await web.CoreWebView2.ExecuteScriptAsync(script);}
    static async Task Wait(string condition){
        for(int i=0;i<95;i++){
            if(await Eval("Boolean("+condition+")")=="true")return;
            await Task.Delay(85);
        }
        throw new Exception("Missing condition: "+condition);
    }
    static void Require(bool value,string msg){if(!value)throw new Exception(msg);Console.WriteLine("PASS "+msg);}
    static async Task Click(string id){
        await Wait("document.getElementById('"+id+"') && !document.getElementById('"+id+"').disabled");
        await Eval("document.getElementById('"+id+"').click()");
    }
    static object Options(string path,string mode){
        var type=TypeOf("ApiSettings");
        var setting=Activator.CreateInstance(type,true);
        type.GetProperty("Endpoint").SetValue(setting,endpoint+"/v1/chat/completions",null);
        type.GetProperty("Model").SetValue(setting,"test-structure",null);
        type.GetProperty("Protocol").SetValue(setting,mode,null);
        type.GetProperty("Key").SetValue(setting,"only-a-fake-fixture",null);
        type.GetMethod("Save").Invoke(setting,new object[]{path,true});
        var loaded=type.GetMethod("Read").Invoke(null,new object[]{path});
        var token=type.GetProperty("Key").GetValue(loaded,null) as string;
        Require(token=="only-a-fake-fixture" && !File.ReadAllText(path).Contains(token),"desktop key roundtrip and no plaintext in config");
        type.GetMethod("Save").Invoke(setting,new object[]{path,false});
        Require(!File.ReadAllText(path).Contains(token) && String.IsNullOrEmpty((string)type.GetProperty("Key").GetValue(type.GetMethod("Read").Invoke(null,new object[]{path}),null)),"session-only option");
        return loaded;
    }
    static async Task Run(Type t,string dir){
        Require((await Eval("document.querySelectorAll('[data-item]').length"))=="5","native sample stage");
        await Click("expand");await Wait("!document.getElementById('focusLine').hidden");await Click("expand");
        await Click("ai");await Wait("document.getElementById('configure')");
        Require(await Eval("document.getElementById('send').disabled")=="true","unconfigured endpoint cannot submit");
        await Click("close");
        var opt=Options(Path.Combine(dir,"api.json"),"json_schema");
        t.GetField("Options",flags).SetValue(form,opt);
        using(var dialog=(Form)Activator.CreateInstance(TypeOf("SettingsWindow"),flags,null,new object[]{opt,Path.Combine(dir,"api.json")},null)){
            Require(!dialog.Controls.OfType<ComboBox>().Any(),"no manual output format");
            Require((string)TypeOf("ApiSettings").GetMethod("FormatFor").Invoke(null,new object[]{"https://api.deepseek.com/v1"})=="json_object","DeepSeek automatic JSON");
            dialog.ShowInTaskbar=false;dialog.Opacity=0;dialog.Show(form);
            await Task.Delay(170);
            using(var bitmap=new Bitmap(dialog.Width,dialog.Height)){
                dialog.DrawToBitmap(bitmap,new Rectangle(0,0,dialog.Width,dialog.Height));
                bitmap.Save(Path.Combine(output,"config.png"));
            }
            dialog.Close();
        }
        var p=Path.Combine(output,"fixture.docx");
        await Eval("(()=>{const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob('"+Convert.ToBase64String(File.ReadAllBytes(p))+"'),c=>c.charCodeAt(0))],'台本.docx'));const f=document.querySelector('#scriptFile');f.files=dt.files;f.dispatchEvent(new Event('change'));})()");
        await Wait("document.querySelector('#sample').hidden && document.querySelector('#actors').children.length===3 && document.querySelectorAll('#items .token,#sets .token').length===4");
        Console.WriteLine("PASS native import docx");
        await Click("scenes");await Eval("document.querySelector('[data-scene=\"1\"]').click()");
        await Click("spread");
        Require(await Eval("document.getElementById('play').disabled && document.querySelector('#actionCount').textContent.includes('0 步') && document.querySelectorAll('#people .actorName').length===3 && !document.querySelector('#people .objectName')")=="true","native cast placement is silent and labels are in circles");
        await Click("draw");
        await Eval("document.querySelector('#row4').click()");
        await Click("propAdd");await Eval("document.querySelector('#memberName').value='汽笛'");await Click("ok");
        await Click("lineEdit");await Eval("document.querySelector('#lineText').value='小满，（转身）等一下。'");await Click("ok");
        await Click("edit");
        await Eval("document.querySelector('#noteText').value='private-note-marker'");
        await Click("ok");await Click("ai");await Wait("document.getElementById('send')");
        Require(await Eval("document.querySelector('#scope').value==='scene' && document.querySelector('#scope').options.length===2")=="true","simplified scope");
        await Capture("native-ai.png");
        Require((await Eval("document.querySelector('#modal').textContent.includes('only-a-fake-fixture')"))=="false","AI dialog has no credential");
        await Click("send");await Wait("document.querySelector('#changes')");
        await Capture("native-review.png");
        Require((await Eval("document.querySelectorAll('#changes input').length"))=="4","three grounded proposals plus one local cue in current scene");
        await Click("apply");await Wait("document.querySelector('#bookTitle').textContent.includes('AI 整理')");
        Require(await Eval("document.querySelector('#comment').textContent==='private-note-marker' && document.querySelectorAll('[data-item]').length===3")=="true","copy retained stage and note");
        await Click("manage");await Wait("document.querySelector('#peopleList').innerText.includes('别名 爸')");
        await Click("done");
        await Wait("document.querySelector('#row4 .who')?.textContent==='老周' && document.querySelector('#row5 .dir')?.textContent==='（转身）' && document.querySelector('#row6 .who')?.textContent==='老周' && document.querySelector('#row6 .dialogue')?.textContent==='等一下。'");
        Require(await Eval("!document.querySelector('#items').innerText.includes('汽笛')")=="true","false prop removed");
        await Capture("split.png");
        Console.WriteLine("PASS inline direction and alias");
        for(int n=0;n<2;n++){
            TypeOf("ApiSettings").GetProperty("Protocol").SetValue(opt,n==0?"json_object":"prompt",null);
            await Click("ai");await Click("send");
            await Wait("document.getElementById('resume')");
            Require((await Eval("document.querySelector('#modal').textContent.includes('"+(n==0?"密钥":"JSON")+"')"))=="true","handled error "+n);
            await Click("close");
        }
        await Click("ai");await Click("send");
        var marker=Path.Combine(output,"request-started");
        for(int i=0;i<80&&!File.Exists(marker);i++)await Task.Delay(10);
        Require(File.Exists(marker),"cancel while HTTP request in flight");
        await Click("abort");await Task.Delay(450);
        Require(await Eval("!document.getElementById('modal').open")=="true","cancel");
        await Click("ai");await Click("send");await Wait("document.getElementById('resume')");await Click("resume");await Wait("document.getElementById('dismiss')");await Click("dismiss");
        Console.WriteLine("PASS retry");
        await Wait("document.getElementById('save').textContent.includes('已存')");
        web.CoreWebView2.Reload();
        await Task.Delay(400);
        await Wait("document.getElementById('comment')?.textContent==='private-note-marker'");
        Console.WriteLine("PASS native reload");
        await Click("stageOptions");await Eval("document.querySelector('[data-ratio=\\\"3:2\\\"]').click()");await Click("ok");
        await Click("propAdd");await Eval("document.getElementById('memberName').value='测试椅';document.getElementById('propCount').value='3'");await Click("ok");
        await Wait("document.querySelector('#sets .token:last-child .stock')?.innerText==='3'");
        await Wait("document.getElementById('save').textContent.includes('已存')");
        web.CoreWebView2.Reload();await Task.Delay(400);
        await Wait("document.querySelector('#sets .token:last-child .stock')?.innerText==='3' && document.querySelector('#floor').style.getPropertyValue('--ratio')==='1.5'");
        Console.WriteLine("PASS desktop ratio and grouped stock persisted");
        await Click("stageOptions");await Click("metric");await Click("ok");
        await Click("setAdd");await Click("ok");
        await Wait("document.querySelector('#props').textContent.includes('地毯')");
        Require(await Eval("document.getElementById('play').disabled && document.querySelector('#actionCount').textContent.includes('0 步')")=="true","native scenery is preset only");
        await Click("setNames");await Wait("!document.querySelector('#props .objectName')");
        await Click("plans");await Click("saveSet");await Click("ok");
        await Click("preview");await Click("allCue");await Click("pauseCue");await Click("exitCue");
        await Click("reviewStage");await Wait("document.querySelector('#modal').textContent.includes('初始预置')");await Click("close");
        await Wait("document.getElementById('save').textContent.includes('已存')");
        web.CoreWebView2.Reload();await Task.Delay(400);
        await Wait("document.querySelector('#props')?.textContent.includes('地毯') && document.querySelector('#grid').getAttribute('width')==='64'");
        await Click("plans");await Wait("document.querySelector('[data-use]')");await Click("close");
        Require(await Eval("!document.querySelector('#props .objectName') && document.getElementById('play').disabled")=="true","native name preference and silent preset persisted");
        Console.WriteLine("PASS desktop metric, set plan, playback, checks and reopen");
    }
}
