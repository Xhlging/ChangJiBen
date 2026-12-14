using System;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Drawing;

namespace ChangJi
{
    internal sealed class ApiSettings
    {
        public string Endpoint { get; set; }
        public string Model { get; set; }
        public string Protocol { get; set; }
        public string EncryptedKey { get; set; }
        [ScriptIgnore] public string Key { get; set; }

        public static string FormatFor(string endpoint)
        {
            return new Uri(endpoint).Host=="api.deepseek.com" ? "json_object" : "json_schema";
        }

        public static string NormalizeEndpoint(string input)
        {
            string s = (input ?? "").Trim().TrimEnd('/');
            Uri uri;
            if (!Uri.TryCreate(s, UriKind.Absolute, out uri) || string.IsNullOrEmpty(uri.Host)
                || !string.IsNullOrEmpty(uri.UserInfo) || !string.IsNullOrEmpty(uri.Query) || !string.IsNullOrEmpty(uri.Fragment))
                throw new InvalidOperationException("请填写完整的 API 地址，密钥请单独填写。地址中不要包含参数、用户名或片段。");
            bool local = uri.Host == "localhost" || uri.Host == "127.0.0.1" || uri.Host == "[::1]";
            if(uri.Scheme != "https" && !(local && uri.Scheme == "http"))
                throw new InvalidOperationException("远程接口请使用 HTTPS。本机 localhost 或 127.0.0.1 可以使用 HTTP。");
            if(uri.AbsolutePath == "/") s += "/v1";
            if(!s.EndsWith("/chat/completions",StringComparison.OrdinalIgnoreCase)) s += "/chat/completions";
            return new Uri(s).AbsoluteUri;
        }

        public static ApiSettings Read(string path)
        {
            var empty = new ApiSettings { Endpoint="", Model="", Key="", Protocol="json_schema", EncryptedKey="" };
            if (!File.Exists(path)) return empty;
            try {
                var s = new JavaScriptSerializer().Deserialize<ApiSettings>(File.ReadAllText(path, Encoding.UTF8));
                s.Endpoint=NormalizeEndpoint(s.Endpoint);
                s.Protocol=FormatFor(s.Endpoint);
                s.Key="";
                if(!string.IsNullOrEmpty(s.EncryptedKey)) {
                    var encrypted = Convert.FromBase64String(s.EncryptedKey);
                    s.Key=Encoding.UTF8.GetString(ProtectedData.Unprotect(encrypted,Encoding.UTF8.GetBytes(s.Endpoint),DataProtectionScope.CurrentUser));
                }
                return s;
            } catch {return empty;}
        }

        public void Save(string path, bool persistKey)
        {
            EncryptedKey=persistKey && !string.IsNullOrEmpty(Key)
                ? Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(Key),Encoding.UTF8.GetBytes(Endpoint),DataProtectionScope.CurrentUser)) : "";
            var json = new JavaScriptSerializer().Serialize(this);
            File.WriteAllText(path+".tmp",json,new UTF8Encoding(false));
            if (File.Exists(path)) File.Replace(path+".tmp",path,null);
            else File.Move(path+".tmp",path);
        }

        // Only non-secret metadata is passed to the document.
        public object PublicOptions()
        {
            return new { desktop=true, configured=!string.IsNullOrEmpty(Endpoint)&&!string.IsNullOrEmpty(Model), endpoint=Endpoint,model=Model,protocol=Protocol,hasKey=!string.IsNullOrEmpty(Key) };
        }
    }

    internal sealed class SettingsWindow : Form
    {
        public ApiSettings Settings;
        private readonly string path;
        private readonly TextBox endpoint, model, key;
        private readonly Label problem;
        private readonly CheckBox remember;
        private bool changed;
        public SettingsWindow(ApiSettings old, string configPath)
        {
            path=configPath;
            Font=new Font("Microsoft YaHei UI",10F);
            Text="AI 整理 · 接口设置";
            FormBorderStyle=FormBorderStyle.FixedDialog;
            ShowInTaskbar=false; MinimizeBox=MaximizeBox=false;
            StartPosition=FormStartPosition.CenterParent;
            AutoScaleDimensions=new SizeF(96F,96F);AutoScaleMode=AutoScaleMode.Dpi;
            ClientSize=new Size(595,479); BackColor=Color.FromArgb(250,250,247);
            var heading=LabelAt("OpenAI 兼容接口",18,32);
            heading.Font=new Font(Font.FontFamily,14F,FontStyle.Bold);
            LabelAt("API 地址",65,22);
            endpoint=Field(old.Endpoint,90);
            LabelAt("可填服务商提供的基础地址（含版本），或完整的 /chat/completions 地址。",121,28).ForeColor=Color.DimGray;
            LabelAt("模型名",157,22);
            model=Field(old.Model,182);
            LabelAt("API 密钥（本机免密接口可以留空）",222,22);
            key=Field(old.Key,247);key.UseSystemPasswordChar=true;
            remember=new CheckBox{Left=24,Top=280,Width=548,Height=27,Text="使用 Windows 当前用户加密保存密钥（默认只在本次运行使用）",Checked=!String.IsNullOrEmpty(old.EncryptedKey)};
            Controls.Add(remember);
            endpoint.TextChanged+=(s,e)=>{
                if(!changed){key.Clear();remember.Checked=false;changed=true;problem.Text="地址已更改，请为新接口重新填写密钥。";}
            };
            LabelAt("保存设置不会发送台本。只向你信任的地址提交文字和密钥。",317,28).ForeColor=Color.DimGray;
            problem=LabelAt("",347,49);problem.ForeColor=Color.FromArgb(158,60,43);
            var ok=new Button{Text="保存设置",Left=444,Top=411,Height=40,Width=127,BackColor=Color.FromArgb(19,101,86),ForeColor=Color.White,FlatStyle=FlatStyle.Flat};
            var cancel=new Button{Text="取消",Left=335,Top=411,Height=40,Width=96,DialogResult=DialogResult.Cancel};
            var clear=new Button{Text="清除设置",Left=24,Top=411,Height=40,Width=112};
            clear.Click+=(s,e)=>{
                if(MessageBox.Show(this,"清除已保存的地址、模型名与密钥？","清除接口设置",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;
                try{if(File.Exists(path))File.Delete(path);Settings=ApiSettings.Read(path);DialogResult=DialogResult.OK;}
                catch{problem.Text="暂时无法清除本机设置。";}
            };
            Controls.Add(ok);Controls.Add(cancel);Controls.Add(clear);AcceptButton=ok;CancelButton=cancel;
            ok.Click+=(s,e)=>SaveSettings();
        }
        private Label LabelAt(string text,int top,int height)
        {
            var label=new Label{Text=text,Left=24,Top=top,Width=547,Height=height,ForeColor=Color.FromArgb(32,46,44)};
            Controls.Add(label);return label;
        }
        private TextBox Field(string value, int top)
        {
            var field=new TextBox{Left=24,Top=top,Width=547,Text=value??"",MaxLength=2048};
            Controls.Add(field);return field;
        }
        private void SaveSettings()
        {
            try{
                var address=ApiSettings.NormalizeEndpoint(endpoint.Text);
                if(String.IsNullOrWhiteSpace(model.Text)){problem.Text="请填写服务商提供的模型名。";return;}
                Settings=new ApiSettings{Endpoint=address,Key=key.Text.Trim(),Model=model.Text.Trim(),
                    Protocol=ApiSettings.FormatFor(address)};
                Settings.Save(path,remember.Checked);DialogResult=DialogResult.OK;
            }catch(InvalidOperationException ex){problem.Text=ex.Message;}
            catch{problem.Text="保存失败，请检查地址和本机配置目录。";}
        }
    }

    internal static class ChatApi
    {
        private static readonly HttpClient Client = new HttpClient(new HttpClientHandler{
            AllowAutoRedirect=false, UseCookies=false, AutomaticDecompression=DecompressionMethods.GZip | DecompressionMethods.Deflate
        }) { Timeout=TimeSpan.FromSeconds(180), MaxResponseContentBufferSize=4*1024*1024 };

        static ChatApi() { ConfigureTls(); ServicePointManager.DefaultConnectionLimit=3; }

        // 本程序没有 app.config，运行时按旧版应用处理，默认协议只有 Ssl3 和 Tls；
        // 而 SecurityProtocolType.SystemDefault 在 .NET Framework 4.8 上会让每次 HTTPS 请求抛出
        // ArgumentException（SslProtocolType 枚举无效）。必须显式启用 TLS 1.2，系统支持时再加 TLS 1.3。
        internal static void ConfigureTls()
        {
            ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
            try{ServicePointManager.SecurityProtocol|=SecurityProtocolType.Tls12|(SecurityProtocolType)12288;}
            catch(NotSupportedException){}
            catch(ArgumentException){}
        }

        public static async Task<string> SendAsync(ApiSettings options, string payload, CancellationToken ct)
        {
            if (String.IsNullOrWhiteSpace(options.Model) || String.IsNullOrEmpty(options.Endpoint)) throw new InvalidOperationException("请先设置接口地址和模型名。");
            if (String.IsNullOrEmpty(payload)||payload.Length>4*1024*1024) throw new InvalidOperationException("本次请求过长，请改选当前场。");
            using(var request=new HttpRequestMessage(HttpMethod.Post,ApiSettings.NormalizeEndpoint(options.Endpoint))){
                if(!string.IsNullOrEmpty(options.Key)){
                    try{request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",options.Key);}
                    catch(FormatException){throw new InvalidOperationException("密钥含有 HTTP 头不允许的字符（例如全角标点或换行），请只粘贴服务商给出的令牌。");}
                }
                request.Content=new StringContent(payload,Encoding.UTF8,"application/json");
                HttpResponseMessage response;
                try{response=await Client.SendAsync(request,ct);}
                catch(OperationCanceledException){
                    if(ct.IsCancellationRequested)throw;
                    throw new InvalidOperationException("接口在 180 秒内没有返回。请稍后再试，或把台本拆成更短的段落。");
                }
                catch(HttpRequestException ex){throw new InvalidOperationException(Explain(ex));}
                using(response){
                    int code=(int)response.StatusCode;
                    if(!response.IsSuccessStatusCode){
                        string detail=await ServerDetail(response);
                        string note=String.IsNullOrEmpty(detail)?"":"　服务端说明："+detail;
                        if(code==401 || code==403)throw new InvalidOperationException("接口拒绝访问，请核对密钥和模型权限。"+note);
                        if(code==429)throw new InvalidOperationException("请求受限，请检查接口额度或稍后再试。"+note);
                        if(code==404)throw new InvalidOperationException("找不到接口或模型。请核对地址和模型名。"+note);
                        if((code==400 || code==422) && System.Text.RegularExpressions.Regex.IsMatch(detail,"json_schema|response_format",System.Text.RegularExpressions.RegexOptions.IgnoreCase)
                            && System.Text.RegularExpressions.Regex.IsMatch(detail,"unsupported|not supported|does not support|不支持",System.Text.RegularExpressions.RegexOptions.IgnoreCase))
                            throw new InvalidOperationException("接口不支持严格结构。"+note);
                        if(code==400 || code==422)throw new InvalidOperationException("接口不接受请求。请核对模型名、上下文长度和接口的结构化输出支持。"+note);
                        if(code>=300 && code<400)throw new InvalidOperationException("接口发生重定向，已停止。请直接填写最终地址。"+note);
                        throw new InvalidOperationException("服务商返回 HTTP "+code+"，本机数据没有改变。"+note);
                    }
                    try{return await response.Content.ReadAsStringAsync();}
                    catch(HttpRequestException){throw new InvalidOperationException("接口返回的内容超过 4 MB 或连接中断，请把台本拆成更短的段落后重试。");}
                }
            }
        }

        // 把底层的传输异常翻译成可以照着排查的说明，并保留最内层信息。
        private static string Explain(Exception error)
        {
            string deepest=error.Message;
            WebException web=error as WebException;
            for(Exception cause=error.InnerException;cause!=null;cause=cause.InnerException){
                deepest=cause.Message;
                if(cause is WebException)web=(WebException)cause;
            }
            if(deepest.IndexOf("maximum buffer size",StringComparison.OrdinalIgnoreCase)>=0)
                return "接口返回的内容超过 4 MB，请把台本拆成更短的段落后重试。";
            string hint="";
            if(web!=null){
                switch(web.Status){
                    case WebExceptionStatus.NameResolutionFailure: hint="找不到接口域名，请核对地址和本机网络（含系统代理）。";break;
                    case WebExceptionStatus.ProxyNameResolutionFailure: hint="系统代理的地址无法解析，请检查代理软件。";break;
                    case WebExceptionStatus.ConnectFailure: hint="无法连接服务器，请检查网络、防火墙或代理软件。";break;
                    case WebExceptionStatus.Timeout: hint="连接超时，请检查网络和代理软件。";break;
                    case WebExceptionStatus.TrustFailure: hint="HTTPS 证书验证失败，请不要在不信任的网络里填写密钥。";break;
                    case WebExceptionStatus.SecureChannelFailure: hint="HTTPS 握手失败，请检查系统时间、代理软件或杀毒软件的证书拦截。";break;
                }
            }
            if(hint.Length==0)hint="连接失败，请检查接口地址、网络、系统代理和 HTTPS 证书。";
            return hint+"（"+Clip(deepest)+"）";
        }

        // 服务商常在错误正文里说明原因（例如 token 无效）。只取一小段文字看，WAF 的 HTML 页面不显示。
        private static async Task<string> ServerDetail(HttpResponseMessage response)
        {
            string text;
            try{text=await response.Content.ReadAsStringAsync();}
            catch{return "";}
            if(String.IsNullOrWhiteSpace(text))return "";
            text=text.Trim();
            if(text.StartsWith("<",StringComparison.Ordinal))return "";
            try{
                var root=new JavaScriptSerializer().DeserializeObject(text) as System.Collections.Generic.IDictionary<string,object>;
                if(root!=null){
                    object value;
                    if(root.TryGetValue("detail",out value) && value is string)return Clip((string)value);
                    if(root.TryGetValue("error",out value)){
                        var nested=value as System.Collections.Generic.IDictionary<string,object>;
                        object message;
                        if(nested!=null && nested.TryGetValue("message",out message) && message is string)return Clip((string)message);
                        if(value is string)return Clip((string)value);
                    }
                    if(root.TryGetValue("message",out value) && value is string)return Clip((string)value);
                }
            }catch{}
            return Clip(text);
        }
        private static string Clip(string value)
        {
            string s=(value??"").Replace("\r"," ").Replace("\n"," ").Trim();
            return s.Length<=200?s:s.Substring(0,200)+"…";
        }
    }
}
