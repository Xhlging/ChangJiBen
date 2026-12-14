using System;
using System.IO;
using System.Drawing;
using System.Text;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Net;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ChangJi
{
    internal static class Program
    {
        internal static readonly string LibDir=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"话剧场记资料","运行组件");
        [STAThread]
        public static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            AppDomain.CurrentDomain.AssemblyResolve+=(sender,args)=>{
                string name=new AssemblyName(args.Name).Name;
                if(name!="Microsoft.Web.WebView2.Core" && name!="Microsoft.Web.WebView2.WinForms")return null;
                return Assembly.LoadFrom(Path.Combine(LibDir,name+".dll"));
            };
            try {
                Start();
            } catch(Exception e){
                MessageBox.Show("请保留本程序旁的“话剧场记资料”文件夹，并确认已安装 Edge WebView2 运行时。\n"+e.Message,
                    "场记本 · 启动失败",MessageBoxButtons.OK,MessageBoxIcon.Warning);
            }
        }
        [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
        private static void Start()
        {
            ChatApi.ConfigureTls();
            CoreWebView2Environment.SetLoaderDllFolderPath(LibDir);
            var dataRoot=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"ChangJiBen");
            using(var window=new DesktopWindow(dataRoot)) Application.Run(window);
        }
    }

    internal sealed class Message
    {
        public string id {get;set;}
        public string action {get;set;}
        public string body {get;set;}
    }

    internal class DesktopWindow : Form
    {
        private const string Page="https://changjiben.invalid/";
        internal readonly WebView2 View=new WebView2();
        internal ApiSettings Options;
        private readonly string data,config;
        private CancellationTokenSource active;
        private int inFlight;
        private readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=12*1024*1024};

        internal DesktopWindow(string directory)
        {
            data=directory;Directory.CreateDirectory(data);
            config=Path.Combine(directory,"api.json");
            Options=ApiSettings.Read(config);
            Text="场记本 · 话剧排练";
            Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            AutoScaleMode=AutoScaleMode.Dpi;
            MinimumSize=new Size(820,590);
            StartPosition=FormStartPosition.CenterScreen;
            ClientSize=new Size(1390,860);
            WindowState=FormWindowState.Maximized;
            View.Dock=DockStyle.Fill;
            View.DefaultBackgroundColor=Color.FromArgb(250,250,247);
            Controls.Add(View);
            Shown+=async (s,e)=>{
                try{await InitializePage();}
                catch(Exception ex){
                    MessageBox.Show(this,"桌面组件启动失败。可先打开“话剧场记资料”中的场记本.html 离线工作。\n"+ex.Message,
                        "场记本",MessageBoxButtons.OK,MessageBoxIcon.Warning);Close();
                }
            };
            FormClosing+=(s,e)=>{if(active!=null)active.Cancel();};
        }

        // Only the embedded, immutable document can call the desktop bridge.
        private async Task InitializePage()
        {
            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(data,"WebView"));
            await View.EnsureCoreWebView2Async(env);
            var core=View.CoreWebView2;
            core.Settings.IsStatusBarEnabled=false;
            core.Settings.AreHostObjectsAllowed=false;
            core.Settings.IsWebMessageEnabled=true;
            core.Settings.AreDevToolsEnabled=false;
            core.Settings.IsPasswordAutosaveEnabled=false;
            core.Settings.IsGeneralAutofillEnabled=false;
            core.Settings.IsBuiltInErrorPageEnabled=false;
            core.Settings.AreDefaultContextMenusEnabled=false;
            core.NavigationStarting+=(s,e)=>{if(e.Uri!=Page)e.Cancel=true;};
            core.NewWindowRequested+=(s,e)=>{e.Handled=true;};
            core.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
            core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
            core.WebResourceRequested+=(s,e)=>{
                if(e.Request.Uri==Page){
                    var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("app.html");
                    e.Response=env.CreateWebResourceResponse(stream,200,"OK","Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
                }else if(!e.Request.Uri.StartsWith("blob:"+Page,StringComparison.Ordinal)){
                    e.Response=env.CreateWebResourceResponse(null,404,"Not found","");
                }
            };
            core.DocumentTitleChanged+=(s,e)=>Text=core.DocumentTitle;
            core.WebMessageReceived+=Receive;
            core.DownloadStarting+=StartSaving;
            core.Navigate(Page);
        }
        private void StartSaving(object sender,CoreWebView2DownloadStartingEventArgs e)
        {
            var defer=e.GetDeferral();
            e.Handled=true;
            BeginInvoke(new Action(()=>{
                try {
                    using(var dialog=new SaveFileDialog()){
                        dialog.FileName=Path.GetFileName(e.ResultFilePath);
                        bool image=dialog.FileName.EndsWith(".png",StringComparison.OrdinalIgnoreCase);
                        dialog.Title=image?"保存本句走位图":"保存场记本文件";
                        dialog.Filter=image?"PNG 图片 (*.png)|*.png":"JSON 文件 (*.json)|*.json";
                        if(dialog.ShowDialog(this)==DialogResult.OK)e.ResultFilePath=dialog.FileName;
                        else e.Cancel=true;
                    }
                }catch{e.Cancel=true;}
                finally{defer.Complete();}
            }));
        }
        private void Answer(string id, object value, string error)
        {
            if(!IsDisposed && View.CoreWebView2!=null && View.CoreWebView2.Source==Page)
                View.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {id=id,result=value,error=error}));
        }
        private async void Receive(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if(e.Source!=Page)return;
            Message msg;
            try{msg=json.Deserialize<Message>(e.WebMessageAsJson);}
            catch{return;}
            if(msg==null || String.IsNullOrWhiteSpace(msg.id) || msg.id.Length>64)return;
            try{
                switch(msg.action){
                    case "options": Answer(msg.id,Options.PublicOptions(),null);break;
                    case "configure":
                        if(active!=null)throw new InvalidOperationException("请先取消正在进行的整理。");
                        using(var f=new SettingsWindow(Options,config)){
                            if(f.ShowDialog(this)==DialogResult.OK)Options=f.Settings;
                        }
                        Answer(msg.id,Options.PublicOptions(),null);break;
                    case "cancel":
                        if(active!=null)active.Cancel();
                        Answer(msg.id,true,null);break;
                    case "request":
                        if(inFlight>=3)throw new InvalidOperationException("请等待当前校对完成。");
                        if(active==null)active=new CancellationTokenSource();
                        inFlight++;
                        try{
                            var response=await ChatApi.SendAsync(Options,msg.body,active.Token);
                            Answer(msg.id,response,null);
                        } finally{
                            if(--inFlight==0){active.Dispose();active=null;}
                        }
                        break;
                    default:Answer(msg.id,null,"不支持的操作。");break;
                }
            }
            catch(OperationCanceledException){Answer(msg.id,null,"请求已取消或超时，没有改动台本。");}
            catch(InvalidOperationException ex){Answer(msg.id,null,ex.Message);}
            catch(Exception ex){Answer(msg.id,null,"连接失败，请检查接口地址、网络和 HTTPS 证书。（"+ex.Message+"）");}
        }
    }
}
