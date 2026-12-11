using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;

namespace ThozhanAI
{
    public class Program
    {
        private static string RootDir;
        private static string PublicDir;
        private static readonly Dictionary<string, string> Env = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        private static readonly DateTime StartedAt = DateTime.UtcNow;

        public static void Main(string[] args)
        {
            int port = 0;
            if (args != null && args.Length > 0) int.TryParse(args[0], out port);
            StartServer(Directory.GetCurrentDirectory(), port);
        }

        public static void StartServer(string rootDir, int overridePort = 0)
        {
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12 | SecurityProtocolType.Tls11 | SecurityProtocolType.Tls;

            RootDir = string.IsNullOrEmpty(rootDir) ? Directory.GetCurrentDirectory() : rootDir;
            if (!Directory.Exists(Path.Combine(RootDir, "public")))
            {
                string exeDir = AppDomain.CurrentDomain.BaseDirectory;
                string parent = Directory.GetParent(exeDir.TrimEnd('\\', '/')).FullName;
                if (Directory.Exists(Path.Combine(parent, "public")))
                {
                    RootDir = parent;
                }
            }
            PublicDir = Path.Combine(RootDir, "public");

            LoadEnv(Path.Combine(RootDir, ".env"));

            int port = 3456;
            string portEnv = GetEnv("THOZHAN_PORT");
            if (!string.IsNullOrEmpty(portEnv))
            {
                int parsed;
                if (int.TryParse(portEnv, out parsed) && parsed > 0 && parsed < 65536) port = parsed;
            }
            if (overridePort > 0 && overridePort < 65536)
            {
                port = overridePort;
            }

            TcpListener listenerV4 = new TcpListener(IPAddress.Loopback, port);
            listenerV4.Start();

            TcpListener listenerV6 = null;
            if (Socket.OSSupportsIPv6)
            {
                try
                {
                    listenerV6 = new TcpListener(IPAddress.IPv6Loopback, port);
                    listenerV6.Start();
                }
                catch { listenerV6 = null; }
            }

            Console.WriteLine("=================================================");
            Console.WriteLine("  THOZHAN AI - Secure Backend Server");
            Console.WriteLine("  URL:      http://localhost:" + port + "/");
            Console.WriteLine("  Public:   " + PublicDir);
            Console.WriteLine("  OpenAI:   " + (HasKey("OPENAI_API_KEY") ? "Connected" : "Demo Placeholder"));
            Console.WriteLine("  Gemini:   " + (HasKey("GEMINI_API_KEY") ? "Connected" : "Demo Placeholder"));
            Console.WriteLine("  Claude:   " + (HasKey("ANTHROPIC_API_KEY") ? "Connected" : "Demo Placeholder"));
            Console.WriteLine("=================================================");

            if (listenerV6 != null)
            {
                Thread v6Thread = new Thread(() => AcceptLoop(listenerV6));
                v6Thread.IsBackground = true;
                v6Thread.Start();
            }

            AcceptLoop(listenerV4);
        }

        private static void AcceptLoop(TcpListener listener)
        {
            while (true)
            {
                try
                {
                    TcpClient client = listener.AcceptTcpClient();
                    ThreadPool.QueueUserWorkItem(HandleClientSafe, client);
                }
                catch (Exception ex)
                {
                    Console.Error.WriteLine("Listener error: " + ex.Message);
                }
            }
        }

        private class SimpleRequest
        {
            public string Method;
            public string Path;
            public string Body;
        }

        private static void HandleClientSafe(object state)
        {
            TcpClient client = (TcpClient)state;
            try
            {
                client.ReceiveTimeout = 30000;
                client.SendTimeout = 60000;
                using (client)
                using (NetworkStream stream = client.GetStream())
                {
                    SimpleRequest req = ReadHttpRequest(stream);
                    if (req == null) return;
                    RouteRequest(req, stream);
                }
            }
            catch { }
        }

        private static SimpleRequest ReadHttpRequest(NetworkStream stream)
        {
            MemoryStream headerBuf = new MemoryStream();
            byte[] one = new byte[1];
            int matchCount = 0;
            while (headerBuf.Length < 65536)
            {
                int r = stream.Read(one, 0, 1);
                if (r <= 0) break;
                headerBuf.WriteByte(one[0]);
                byte b = one[0];
                if ((matchCount == 0 && b == '\r') || (matchCount == 1 && b == '\n') ||
                    (matchCount == 2 && b == '\r') || (matchCount == 3 && b == '\n'))
                {
                    matchCount++;
                    if (matchCount == 4) break;
                }
                else
                {
                    matchCount = (b == '\r') ? 1 : 0;
                }
            }
            if (headerBuf.Length == 0) return null;

            string headerText = Encoding.ASCII.GetString(headerBuf.ToArray());
            string[] lines = headerText.Split(new[] { "\r\n" }, StringSplitOptions.None);
            if (lines.Length == 0) return null;
            string[] reqLine = lines[0].Split(' ');
            if (reqLine.Length < 2) return null;

            string method = reqLine[0].ToUpperInvariant();
            string rawUrl = reqLine[1];
            int qIdx = rawUrl.IndexOf('?');
            string path = qIdx >= 0 ? rawUrl.Substring(0, qIdx) : rawUrl;

            int contentLength = 0;
            for (int i = 1; i < lines.Length; i++)
            {
                int colon = lines[i].IndexOf(':');
                if (colon <= 0) continue;
                string name = lines[i].Substring(0, colon).Trim();
                string val = lines[i].Substring(colon + 1).Trim();
                if (name.Equals("Content-Length", StringComparison.OrdinalIgnoreCase))
                {
                    int.TryParse(val, out contentLength);
                }
            }

            string body = "";
            if (contentLength > 0 && contentLength <= 20 * 1024 * 1024)
            {
                byte[] bodyBytes = new byte[contentLength];
                int readTotal = 0;
                while (readTotal < contentLength)
                {
                    int n = stream.Read(bodyBytes, readTotal, contentLength - readTotal);
                    if (n <= 0) break;
                    readTotal += n;
                }
                body = Encoding.UTF8.GetString(bodyBytes, 0, readTotal);
            }

            return new SimpleRequest { Method = method, Path = path, Body = body };
        }

        private static void RouteRequest(SimpleRequest req, NetworkStream stream)
        {
            if (req.Method == "OPTIONS")
            {
                WriteResponse(stream, 204, "No Content", "text/plain", new byte[0]);
                return;
            }

            if (req.Path == "/api/health" && req.Method == "GET")
            {
                var health = new Dictionary<string, object> {
                    { "status", "ok" },
                    { "service", "THOZHAN AI Backend" },
                    { "uptimeSeconds", (int)(DateTime.UtcNow - StartedAt).TotalSeconds },
                    { "providers", BuildProvidersSummary() }
                };
                SendJson(stream, 200, health);
                return;
            }

            if (req.Path == "/api/models" && req.Method == "GET")
            {
                var payload = new Dictionary<string, object> {
                    { "models", BuildModelsPayload() },
                    { "providers", BuildProvidersSummary() }
                };
                SendJson(stream, 200, payload);
                return;
            }

            if (req.Path == "/api/chat/stream" && req.Method == "POST")
            {
                HandleChatStream(req, stream);
                return;
            }

            if (req.Path == "/api/tools/image" && req.Method == "POST")
            {
                HandleImageTool(req, stream);
                return;
            }

            if (req.Path == "/api/tools/research" && req.Method == "POST")
            {
                HandleResearchTool(req, stream);
                return;
            }

            if (req.Path == "/api/tools/document" && req.Method == "POST")
            {
                HandleDocumentTool(req, stream);
                return;
            }

            if (req.Path == "/api/tools/code" && req.Method == "POST")
            {
                HandleCodeTool(req, stream);
                return;
            }

            ServeStatic(req.Path, stream);
        }

        private static void LoadEnv(string path)
        {
            foreach (DictionaryEntry de in Environment.GetEnvironmentVariables())
            {
                string k = de.Key as string;
                string v = de.Value as string;
                if (!string.IsNullOrEmpty(k) && v != null) Env[k] = v;
            }
            if (!File.Exists(path)) return;
            foreach (string rawLine in File.ReadAllLines(path, Encoding.UTF8))
            {
                string line = rawLine.Trim();
                if (string.IsNullOrEmpty(line) || line.StartsWith("#")) continue;
                int idx = line.IndexOf('=');
                if (idx <= 0) continue;
                string key = line.Substring(0, idx).Trim();
                string val = line.Substring(idx + 1).Trim();
                if ((val.StartsWith("\"") && val.EndsWith("\"")) || (val.StartsWith("'") && val.EndsWith("'")))
                {
                    if (val.Length >= 2) val = val.Substring(1, val.Length - 2);
                }
                if (!string.IsNullOrEmpty(val))
                {
                    Env[key] = val;
                }
            }
        }

        private static string GetEnv(string key)
        {
            string val;
            return Env.TryGetValue(key, out val) ? (val ?? "").Trim() : "";
        }

        private static bool HasKey(string key)
        {
            string val = GetEnv(key);
            return !string.IsNullOrEmpty(val) && !val.StartsWith("your-", StringComparison.OrdinalIgnoreCase);
        }

        private static List<Dictionary<string, object>> BuildProvidersSummary()
        {
            var list = new List<Dictionary<string, object>>();
            list.Add(new Dictionary<string, object> {
                { "id", "openai" },
                { "name", "OpenAI" },
                { "envVar", "OPENAI_API_KEY" },
                { "connected", HasKey("OPENAI_API_KEY") },
                { "capabilities", new[] { "Chat", "Reasoning", "Vision", "Image Studio" } }
            });
            list.Add(new Dictionary<string, object> {
                { "id", "gemini" },
                { "name", "Google Gemini" },
                { "envVar", "GEMINI_API_KEY" },
                { "connected", HasKey("GEMINI_API_KEY") },
                { "capabilities", new[] { "Chat", "Fast Inference", "Reasoning", "Documents" } }
            });
            list.Add(new Dictionary<string, object> {
                { "id", "anthropic" },
                { "name", "Anthropic Claude" },
                { "envVar", "ANTHROPIC_API_KEY" },
                { "connected", HasKey("ANTHROPIC_API_KEY") },
                { "capabilities", new[] { "Chat", "Creative Writing", "Code", "Analysis" } }
            });
            return list;
        }

        private class ModelBinding
        {
            public string Id;
            public string Name;
            public string Badge;
            public string Description;
            public string ProviderId;
            public string ProviderName;
            public string UpstreamModel;
            public bool Connected;
        }

        private static ModelBinding ResolveModel(string modelId)
        {
            bool hasOpenAI = HasKey("OPENAI_API_KEY");
            bool hasGemini = HasKey("GEMINI_API_KEY");
            bool hasClaude = HasKey("ANTHROPIC_API_KEY");

            switch ((modelId ?? "thozhan-smart").ToLowerInvariant())
            {
                case "thozhan-fast":
                    if (hasGemini) return new ModelBinding { Id = "thozhan-fast", Name = "Thozhan Fast", Badge = "Ultra-Low Latency", Description = "Rapid answers, quick summaries, and crisp everyday tasks.", ProviderId = "gemini", ProviderName = "Google Gemini", UpstreamModel = NonEmpty(GetEnv("THOZHAN_FAST_MODEL"), "gemini-2.0-flash"), Connected = true };
                    if (hasOpenAI) return new ModelBinding { Id = "thozhan-fast", Name = "Thozhan Fast", Badge = "Ultra-Low Latency", Description = "Rapid answers, quick summaries, and crisp everyday tasks.", ProviderId = "openai", ProviderName = "OpenAI", UpstreamModel = NonEmpty(GetEnv("THOZHAN_FAST_MODEL"), "gpt-4o-mini"), Connected = true };
                    if (hasClaude) return new ModelBinding { Id = "thozhan-fast", Name = "Thozhan Fast", Badge = "Ultra-Low Latency", Description = "Rapid answers, quick summaries, and crisp everyday tasks.", ProviderId = "anthropic", ProviderName = "Anthropic Claude", UpstreamModel = NonEmpty(GetEnv("THOZHAN_FAST_MODEL"), "claude-3-5-haiku-latest"), Connected = true };
                    return new ModelBinding { Id = "thozhan-fast", Name = "Thozhan Fast", Badge = "Ultra-Low Latency", Description = "Rapid answers, quick summaries, and crisp everyday tasks.", ProviderId = "demo", ProviderName = "Demo Simulator", UpstreamModel = "thozhan-fast-sim", Connected = false };

                case "thozhan-reasoning":
                    if (hasOpenAI) return new ModelBinding { Id = "thozhan-reasoning", Name = "Thozhan Reasoning", Badge = "Deep Logic", Description = "Step-by-step analytical reasoning for math, architecture, and debugging.", ProviderId = "openai", ProviderName = "OpenAI", UpstreamModel = NonEmpty(GetEnv("THOZHAN_REASONING_MODEL"), "o3-mini"), Connected = true };
                    if (hasClaude) return new ModelBinding { Id = "thozhan-reasoning", Name = "Thozhan Reasoning", Badge = "Deep Logic", Description = "Step-by-step analytical reasoning for math, architecture, and debugging.", ProviderId = "anthropic", ProviderName = "Anthropic Claude", UpstreamModel = NonEmpty(GetEnv("THOZHAN_REASONING_MODEL"), "claude-3-7-sonnet-latest"), Connected = true };
                    if (hasGemini) return new ModelBinding { Id = "thozhan-reasoning", Name = "Thozhan Reasoning", Badge = "Deep Logic", Description = "Step-by-step analytical reasoning for math, architecture, and debugging.", ProviderId = "gemini", ProviderName = "Google Gemini", UpstreamModel = NonEmpty(GetEnv("THOZHAN_REASONING_MODEL"), "gemini-2.5-pro-preview-03-25"), Connected = true };
                    return new ModelBinding { Id = "thozhan-reasoning", Name = "Thozhan Reasoning", Badge = "Deep Logic", Description = "Step-by-step analytical reasoning for math, architecture, and debugging.", ProviderId = "demo", ProviderName = "Demo Simulator", UpstreamModel = "thozhan-reasoning-sim", Connected = false };

                case "thozhan-creative":
                    if (hasClaude) return new ModelBinding { Id = "thozhan-creative", Name = "Thozhan Creative", Badge = "Expressive Studio", Description = "Nuanced storytelling, copywriting, brainstorming, and design ideation.", ProviderId = "anthropic", ProviderName = "Anthropic Claude", UpstreamModel = NonEmpty(GetEnv("THOZHAN_CREATIVE_MODEL"), "claude-3-5-sonnet-latest"), Connected = true };
                    if (hasOpenAI) return new ModelBinding { Id = "thozhan-creative", Name = "Thozhan Creative", Badge = "Expressive Studio", Description = "Nuanced storytelling, copywriting, brainstorming, and design ideation.", ProviderId = "openai", ProviderName = "OpenAI", UpstreamModel = NonEmpty(GetEnv("THOZHAN_CREATIVE_MODEL"), "gpt-4o"), Connected = true };
                    if (hasGemini) return new ModelBinding { Id = "thozhan-creative", Name = "Thozhan Creative", Badge = "Expressive Studio", Description = "Nuanced storytelling, copywriting, brainstorming, and design ideation.", ProviderId = "gemini", ProviderName = "Google Gemini", UpstreamModel = NonEmpty(GetEnv("THOZHAN_CREATIVE_MODEL"), "gemini-2.0-flash"), Connected = true };
                    return new ModelBinding { Id = "thozhan-creative", Name = "Thozhan Creative", Badge = "Expressive Studio", Description = "Nuanced storytelling, copywriting, brainstorming, and design ideation.", ProviderId = "demo", ProviderName = "Demo Simulator", UpstreamModel = "thozhan-creative-sim", Connected = false };

                case "thozhan-smart":
                default:
                    if (hasOpenAI) return new ModelBinding { Id = "thozhan-smart", Name = "Thozhan Smart", Badge = "Flagship All-Rounder", Description = "Balanced intelligence for coding, research, writing, and daily workflows.", ProviderId = "openai", ProviderName = "OpenAI", UpstreamModel = NonEmpty(GetEnv("THOZHAN_SMART_MODEL"), "gpt-4o"), Connected = true };
                    if (hasClaude) return new ModelBinding { Id = "thozhan-smart", Name = "Thozhan Smart", Badge = "Flagship All-Rounder", Description = "Balanced intelligence for coding, research, writing, and daily workflows.", ProviderId = "anthropic", ProviderName = "Anthropic Claude", UpstreamModel = NonEmpty(GetEnv("THOZHAN_SMART_MODEL"), "claude-3-5-sonnet-latest"), Connected = true };
                    if (hasGemini) return new ModelBinding { Id = "thozhan-smart", Name = "Thozhan Smart", Badge = "Flagship All-Rounder", Description = "Balanced intelligence for coding, research, writing, and daily workflows.", ProviderId = "gemini", ProviderName = "Google Gemini", UpstreamModel = NonEmpty(GetEnv("THOZHAN_SMART_MODEL"), "gemini-2.0-flash"), Connected = true };
                    return new ModelBinding { Id = "thozhan-smart", Name = "Thozhan Smart", Badge = "Flagship All-Rounder", Description = "Balanced intelligence for coding, research, writing, and daily workflows.", ProviderId = "demo", ProviderName = "Demo Simulator", UpstreamModel = "thozhan-smart-sim", Connected = false };
            }
        }

        private static List<Dictionary<string, object>> BuildModelsPayload()
        {
            string[] ids = { "thozhan-smart", "thozhan-fast", "thozhan-reasoning", "thozhan-creative" };
            var list = new List<Dictionary<string, object>>();
            foreach (string id in ids)
            {
                ModelBinding m = ResolveModel(id);
                list.Add(new Dictionary<string, object> {
                    { "id", m.Id },
                    { "name", m.Name },
                    { "badge", m.Badge },
                    { "description", m.Description },
                    { "connected", m.Connected },
                    { "mode", m.Connected ? "connected" : "demo" },
                    { "provider", m.ProviderName },
                    { "providerId", m.ProviderId },
                    { "upstreamModel", m.UpstreamModel }
                });
            }
            return list;
        }

        private static string NonEmpty(string a, string b)
        {
            return string.IsNullOrEmpty(a) ? b : a;
        }

        private static Dictionary<string, object> ParseJsonBody(SimpleRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.Body)) return new Dictionary<string, object>();
            JavaScriptSerializer jss = new JavaScriptSerializer();
            jss.MaxJsonLength = 20 * 1024 * 1024;
            return jss.Deserialize<Dictionary<string, object>>(req.Body) ?? new Dictionary<string, object>();
        }

        private static string GetStr(Dictionary<string, object> dict, string key, string fallback = "")
        {
            object val;
            if (dict != null && dict.TryGetValue(key, out val) && val != null) return val.ToString();
            return fallback;
        }

        private static void InitSseHeaders(NetworkStream stream)
        {
            string headers =
                "HTTP/1.1 200 OK\r\n" +
                "Content-Type: text/event-stream; charset=utf-8\r\n" +
                "Cache-Control: no-cache\r\n" +
                "Connection: close\r\n" +
                "X-Content-Type-Options: nosniff\r\n\r\n";
            byte[] hb = Encoding.ASCII.GetBytes(headers);
            stream.Write(hb, 0, hb.Length);
            stream.Flush();
        }

        private static void WriteSseEvent(Stream output, JavaScriptSerializer jss, Dictionary<string, object> payload)
        {
            string json = jss.Serialize(payload);
            byte[] bytes = Encoding.UTF8.GetBytes("data: " + json + "\n\n");
            output.Write(bytes, 0, bytes.Length);
            output.Flush();
        }

        private static void HandleChatStream(SimpleRequest req, NetworkStream stream)
        {
            var body = ParseJsonBody(req);
            string modelId = GetStr(body, "modelId", "thozhan-smart");
            string systemPrompt = GetStr(body, "systemPrompt", "");
            int streamDelayMs = 16;
            object delayObj;
            if (body.TryGetValue("demoDelayMs", out delayObj) && delayObj != null)
            {
                int parsedDelay;
                if (int.TryParse(delayObj.ToString(), out parsedDelay) && parsedDelay >= 0 && parsedDelay <= 100)
                    streamDelayMs = parsedDelay;
            }

            var messages = ExtractMessages(body);
            ModelBinding binding = ResolveModel(modelId);

            InitSseHeaders(stream);
            JavaScriptSerializer jss = new JavaScriptSerializer();

            try
            {
                WriteSseEvent(stream, jss, new Dictionary<string, object> {
                    { "meta", new Dictionary<string, object> {
                        { "modelId", binding.Id },
                        { "modelName", binding.Name },
                        { "provider", binding.ProviderName },
                        { "mode", binding.Connected ? "connected" : "demo" },
                        { "upstreamModel", binding.UpstreamModel }
                    }}
                });

                if (binding.Connected)
                {
                    StreamConnectedProvider(binding, systemPrompt, messages, stream, jss);
                }
                else
                {
                    string demoText = GenerateIntelligentDemoReply(binding, systemPrompt, messages);
                    StreamTextTokens(demoText, streamDelayMs, stream, jss);
                }

                WriteSseEvent(stream, jss, new Dictionary<string, object> {
                    { "done", true },
                    { "mode", binding.Connected ? "connected" : "demo" },
                    { "provider", binding.ProviderName }
                });
            }
            catch (Exception ex)
            {
                try
                {
                    WriteSseEvent(stream, jss, new Dictionary<string, object> { { "error", ex.Message } });
                }
                catch { }
            }
        }

        private static List<Dictionary<string, string>> ExtractMessages(Dictionary<string, object> body)
        {
            var result = new List<Dictionary<string, string>>();
            object rawMsgs;
            if (!body.TryGetValue("messages", out rawMsgs) || rawMsgs == null) return result;
            ArrayList arr = rawMsgs as ArrayList;
            if (arr == null) return result;
            foreach (object item in arr)
            {
                var map = item as Dictionary<string, object>;
                if (map == null) continue;
                string role = GetStr(map, "role", "user");
                string content = GetStr(map, "content", "");
                if (!string.IsNullOrEmpty(content))
                {
                    result.Add(new Dictionary<string, string> {
                        { "role", role },
                        { "content", content }
                    });
                }
            }
            return result;
        }

        private static void StreamConnectedProvider(ModelBinding binding, string customSystem, List<Dictionary<string, string>> messages, Stream output, JavaScriptSerializer jss)
        {
            string sys = string.IsNullOrWhiteSpace(customSystem)
                ? "You are THOZHAN AI (\"Your Intelligent AI Companion\"), a helpful, friendly, and deeply capable AI assistant. Format responses cleanly in Markdown."
                : customSystem;

            if (binding.ProviderId == "openai")
            {
                StreamOpenAI(binding.UpstreamModel, sys, messages, output, jss);
            }
            else if (binding.ProviderId == "gemini")
            {
                StreamGemini(binding.UpstreamModel, sys, messages, output, jss);
            }
            else if (binding.ProviderId == "anthropic")
            {
                StreamAnthropic(binding.UpstreamModel, sys, messages, output, jss);
            }
        }

        private static void StreamOpenAI(string model, string systemPrompt, List<Dictionary<string, string>> messages, Stream output, JavaScriptSerializer jss)
        {
            string baseUrl = NonEmpty(GetEnv("OPENAI_BASE_URL"), "https://api.openai.com/v1").TrimEnd('/');
            string apiKey = GetEnv("OPENAI_API_KEY");

            var msgList = new List<Dictionary<string, object>>();
            msgList.Add(new Dictionary<string, object> { { "role", "system" }, { "content", systemPrompt } });
            foreach (var m in messages)
            {
                msgList.Add(new Dictionary<string, object> { { "role", m["role"] }, { "content", m["content"] } });
            }

            var reqPayload = new Dictionary<string, object> {
                { "model", model },
                { "messages", msgList },
                { "stream", true }
            };

            HttpWebRequest http = (HttpWebRequest)WebRequest.Create(baseUrl + "/chat/completions");
            http.Method = "POST";
            http.ContentType = "application/json";
            http.Headers["Authorization"] = "Bearer " + apiKey;
            byte[] data = Encoding.UTF8.GetBytes(jss.Serialize(reqPayload));
            using (Stream s = http.GetRequestStream()) s.Write(data, 0, data.Length);

            using (HttpWebResponse resp = (HttpWebResponse)http.GetResponse())
            using (StreamReader sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
            {
                string line;
                while ((line = sr.ReadLine()) != null)
                {
                    if (!line.StartsWith("data: ")) continue;
                    string payload = line.Substring(6).Trim();
                    if (payload == "[DONE]") break;
                    var parsed = jss.Deserialize<Dictionary<string, object>>(payload);
                    if (parsed == null || !parsed.ContainsKey("choices")) continue;
                    var choices = parsed["choices"] as ArrayList;
                    if (choices == null || choices.Count == 0) continue;
                    var c0 = choices[0] as Dictionary<string, object>;
                    if (c0 == null || !c0.ContainsKey("delta")) continue;
                    var delta = c0["delta"] as Dictionary<string, object>;
                    string content = GetStr(delta, "content", "");
                    if (!string.IsNullOrEmpty(content))
                    {
                        WriteSseEvent(output, jss, new Dictionary<string, object> { { "delta", content } });
                    }
                }
            }
        }

        private static void StreamGemini(string model, string systemPrompt, List<Dictionary<string, string>> messages, Stream output, JavaScriptSerializer jss)
        {
            string apiKey = GetEnv("GEMINI_API_KEY");
            string url = string.Format("https://generativelanguage.googleapis.com/v1beta/models/{0}:streamGenerateContent?alt=sse&key={1}", Uri.EscapeDataString(model), Uri.EscapeDataString(apiKey));

            var contents = new List<Dictionary<string, object>>();
            foreach (var m in messages)
            {
                string role = m["role"] == "assistant" ? "model" : "user";
                contents.Add(new Dictionary<string, object> {
                    { "role", role },
                    { "parts", new[] { new Dictionary<string, object> { { "text", m["content"] } } } }
                });
            }

            var reqPayload = new Dictionary<string, object> {
                { "systemInstruction", new Dictionary<string, object> {
                    { "parts", new[] { new Dictionary<string, object> { { "text", systemPrompt } } } }
                }},
                { "contents", contents }
            };

            HttpWebRequest http = (HttpWebRequest)WebRequest.Create(url);
            http.Method = "POST";
            http.ContentType = "application/json";
            byte[] data = Encoding.UTF8.GetBytes(jss.Serialize(reqPayload));
            using (Stream s = http.GetRequestStream()) s.Write(data, 0, data.Length);

            using (HttpWebResponse resp = (HttpWebResponse)http.GetResponse())
            using (StreamReader sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
            {
                string line;
                while ((line = sr.ReadLine()) != null)
                {
                    if (!line.StartsWith("data: ")) continue;
                    string payload = line.Substring(6).Trim();
                    var parsed = jss.Deserialize<Dictionary<string, object>>(payload);
                    if (parsed == null || !parsed.ContainsKey("candidates")) continue;
                    var candidates = parsed["candidates"] as ArrayList;
                    if (candidates == null || candidates.Count == 0) continue;
                    var c0 = candidates[0] as Dictionary<string, object>;
                    if (c0 == null || !c0.ContainsKey("content")) continue;
                    var contentObj = c0["content"] as Dictionary<string, object>;
                    if (contentObj == null || !contentObj.ContainsKey("parts")) continue;
                    var parts = contentObj["parts"] as ArrayList;
                    if (parts == null) continue;
                    foreach (object p in parts)
                    {
                        var partMap = p as Dictionary<string, object>;
                        string txt = GetStr(partMap, "text", "");
                        if (!string.IsNullOrEmpty(txt))
                        {
                            WriteSseEvent(output, jss, new Dictionary<string, object> { { "delta", txt } });
                        }
                    }
                }
            }
        }

        private static void StreamAnthropic(string model, string systemPrompt, List<Dictionary<string, string>> messages, Stream output, JavaScriptSerializer jss)
        {
            string apiKey = GetEnv("ANTHROPIC_API_KEY");
            var msgList = new List<Dictionary<string, object>>();
            foreach (var m in messages)
            {
                string role = m["role"] == "assistant" ? "assistant" : "user";
                msgList.Add(new Dictionary<string, object> { { "role", role }, { "content", m["content"] } });
            }

            var reqPayload = new Dictionary<string, object> {
                { "model", model },
                { "max_tokens", 2048 },
                { "system", systemPrompt },
                { "messages", msgList },
                { "stream", true }
            };

            HttpWebRequest http = (HttpWebRequest)WebRequest.Create("https://api.anthropic.com/v1/messages");
            http.Method = "POST";
            http.ContentType = "application/json";
            http.Headers["x-api-key"] = apiKey;
            http.Headers["anthropic-version"] = "2023-06-01";
            byte[] data = Encoding.UTF8.GetBytes(jss.Serialize(reqPayload));
            using (Stream s = http.GetRequestStream()) s.Write(data, 0, data.Length);

            using (HttpWebResponse resp = (HttpWebResponse)http.GetResponse())
            using (StreamReader sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
            {
                string line;
                while ((line = sr.ReadLine()) != null)
                {
                    if (!line.StartsWith("data: ")) continue;
                    string payload = line.Substring(6).Trim();
                    var parsed = jss.Deserialize<Dictionary<string, object>>(payload);
                    if (parsed == null) continue;
                    if (GetStr(parsed, "type") == "content_block_delta" && parsed.ContainsKey("delta"))
                    {
                        var delta = parsed["delta"] as Dictionary<string, object>;
                        string text = GetStr(delta, "text", "");
                        if (!string.IsNullOrEmpty(text))
                        {
                            WriteSseEvent(output, jss, new Dictionary<string, object> { { "delta", text } });
                        }
                    }
                }
            }
        }

        private static void StreamTextTokens(string fullText, int delayMs, Stream output, JavaScriptSerializer jss)
        {
            var chunks = Regex.Matches(fullText, @"\S+\s*|\n+");
            foreach (Match m in chunks)
            {
                WriteSseEvent(output, jss, new Dictionary<string, object> { { "delta", m.Value } });
                if (delayMs > 0) Thread.Sleep(delayMs);
            }
        }

        private static string GenerateIntelligentDemoReply(ModelBinding binding, string systemPrompt, List<Dictionary<string, string>> messages)
        {
            string lastUser = "";
            for (int i = messages.Count - 1; i >= 0; i--)
            {
                if (messages[i]["role"] == "user")
                {
                    lastUser = messages[i]["content"];
                    break;
                }
            }
            string lower = lastUser.ToLowerInvariant();
            string personaNote = "";
            if (binding.Id == "thozhan-reasoning")
                personaNote = "> **Reasoning Trace (`" + binding.Name + "` • Demo Mode):** Breaking the problem into structured hypotheses, edge cases, and verification steps.\n\n";
            else if (binding.Id == "thozhan-creative")
                personaNote = "> **Creative Studio (`" + binding.Name + "` • Demo Mode):** Crafting an expressive, vivid response.\n\n";

            if (lower.Contains("code") || lower.Contains("python") || lower.Contains("javascript") || lower.Contains("typescript") || lower.Contains("react") || lower.Contains("function") || lower.Contains("api") || lower.Contains("sql") || lower.Contains("bug"))
            {
                string lang = lower.Contains("python") ? "python" : (lower.Contains("sql") ? "sql" : "typescript");
                string snippet = lang == "python"
                    ? "```python\nfrom dataclasses import dataclass\nfrom typing import List\n\n@dataclass\nclass CompanionTask:\n    title: str\n    priority: int = 1\n    completed: bool = False\n\ndef prioritize_tasks(tasks: List[CompanionTask]) -> List[CompanionTask]:\n    \"\"\"Return active tasks ordered by highest priority first.\"\"\"\n    active = [t for t in tasks if not t.completed]\n    return sorted(active, key=lambda t: t.priority, reverse=True)\n```"
                    : (lang == "sql"
                    ? "```sql\nSELECT\n    u.id,\n    u.display_name,\n    COUNT(c.id) AS active_conversations,\n    MAX(c.updated_at) AS last_active\nFROM users u\nLEFT JOIN conversations c ON c.user_id = u.id AND c.archived = FALSE\nGROUP BY u.id, u.display_name\nORDER BY last_active DESC\nLIMIT 20;\n```"
                    : "```typescript\nexport interface StreamChunk {\n  delta?: string;\n  done?: boolean;\n  mode: 'connected' | 'demo';\n}\n\nexport async function streamThozhanReply(\n  prompt: string,\n  onToken: (text: string) => void,\n  signal?: AbortSignal\n): Promise<void> {\n  const res = await fetch('/api/chat/stream', {\n    method: 'POST',\n    headers: { 'Content-Type': 'application/json' },\n    body: JSON.stringify({ modelId: 'thozhan-smart', messages: [{ role: 'user', content: prompt }] }),\n    signal\n  });\n  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);\n}\n```");

                return personaNote
                    + "Here is a clean, production-oriented solution tailored to your request:\n\n"
                    + snippet + "\n\n"
                    + "### Key Design Highlights\n"
                    + "- **Type safety & clarity:** Explicit contracts prevent subtle runtime mismatches.\n"
                    + "- **Edge-case handling:** Handles empty inputs, cancellations, and boundary states cleanly.\n"
                    + "- **Next step:** Open **Code Assistant** in the sidebar to debug, refactor, or switch across 11 languages.\n\n"
                    + "_Running in Demo Placeholder mode. Add `OPENAI_API_KEY`, `GEMINI_API_KEY`, or `ANTHROPIC_API_KEY` to `.env` on the server to switch to live model inference._";
            }

            if (lower.Contains("plan") || lower.Contains("roadmap") || lower.Contains("strategy") || lower.Contains("startup") || lower.Contains("business") || lower.Contains("launch"))
            {
                return personaNote
                    + "### Strategic Action Blueprint\n\n"
                    + "Here is a focused execution roadmap tailored to your prompt:\n\n"
                    + "| Phase | Focus Area | Key Deliverable | Success Metric |\n"
                    + "| :--- | :--- | :--- | :--- |\n"
                    + "| **Phase 1: Foundation** | Core value & positioning | Sharp ICP & flagship workflow | First 10 power users |\n"
                    + "| **Phase 2: Velocity** | Onboarding & retention loops | Guided first-run + templates | >40% weekly return rate |\n"
                    + "| **Phase 3: Scale** | Ecosystem & integrations | API hooks & team workspaces | Organic referral growth |\n\n"
                    + "Want me to turn this into a 30-day sprint checklist or pitch outline?";
            }

            int turnCount = messages.Count;
            string contextNote = turnCount > 2
                ? string.Format("I'm keeping full track of our **{0}-message** conversation context. ", turnCount)
                : "";

            return personaNote
                + "Hey! I'm **Thozhan**, your intelligent AI companion. " + contextNote + "Here is a structured breakdown for:\n\n"
                + "> **Your Prompt:** " + Truncate(lastUser, 180) + "\n\n"
                + "### 1. Core Perspective\n"
                + "Approaching this effectively comes down to balancing **clarity of intent**, **practical execution**, and **measurable feedback**. "
                + "Start with the smallest version that proves the concept, then iterate.\n\n"
                + "### 2. Explore THOZHAN Tools\n"
                + "- **Image Studio:** Generate artwork with custom styles & aspect ratios.\n"
                + "- **Document AI:** Upload PDFs or text files for instant summaries & Q&A.\n"
                + "- **Web Research & Code Assistant:** Compile sourced reports or debug multi-language code.\n\n"
                + "_Streamed by `" + binding.Name + "` **Demo Placeholder**. Add an API key in `.env` on the server to enable connected cloud inference._";
        }

        private static string Truncate(string s, int max)
        {
            if (string.IsNullOrEmpty(s)) return "";
            s = s.Replace("\r", " ").Replace("\n", " ").Trim();
            return s.Length <= max ? s : s.Substring(0, max) + "...";
        }

        private static void HandleImageTool(SimpleRequest req, NetworkStream stream)
        {
            var body = ParseJsonBody(req);
            string prompt = GetStr(body, "prompt", "Futuristic neon neural horizon");
            string style = GetStr(body, "style", "Cinematic");
            string aspectRatio = GetStr(body, "aspectRatio", "1:1");

            if (HasKey("OPENAI_API_KEY"))
            {
                try
                {
                    JavaScriptSerializer jss = new JavaScriptSerializer();
                    jss.MaxJsonLength = 20 * 1024 * 1024;
                    string baseUrl = NonEmpty(GetEnv("OPENAI_BASE_URL"), "https://api.openai.com/v1").TrimEnd('/');
                    string size = aspectRatio == "16:9" ? "1792x1024" : (aspectRatio == "9:16" ? "1024x1792" : "1024x1024");
                    var reqPayload = new Dictionary<string, object> {
                        { "model", "dall-e-3" },
                        { "prompt", style + " style: " + prompt },
                        { "n", 1 },
                        { "size", size },
                        { "response_format", "b64_json" }
                    };

                    HttpWebRequest http = (HttpWebRequest)WebRequest.Create(baseUrl + "/images/generations");
                    http.Method = "POST";
                    http.ContentType = "application/json";
                    http.Headers["Authorization"] = "Bearer " + GetEnv("OPENAI_API_KEY");
                    byte[] data = Encoding.UTF8.GetBytes(jss.Serialize(reqPayload));
                    using (Stream s = http.GetRequestStream()) s.Write(data, 0, data.Length);

                    using (HttpWebResponse resp = (HttpWebResponse)http.GetResponse())
                    using (StreamReader sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                    {
                        var parsed = jss.Deserialize<Dictionary<string, object>>(sr.ReadToEnd());
                        var arr = parsed["data"] as ArrayList;
                        var first = arr[0] as Dictionary<string, object>;
                        string b64 = GetStr(first, "b64_json", "");
                        string revised = GetStr(first, "revised_prompt", prompt);
                        SendJson(stream, 200, new Dictionary<string, object> {
                            { "mode", "connected" },
                            { "provider", "OpenAI DALL-E 3" },
                            { "imageDataUrl", "data:image/png;base64," + b64 },
                            { "revisedPrompt", revised },
                            { "style", style },
                            { "aspectRatio", aspectRatio }
                        });
                        return;
                    }
                }
                catch (Exception ex)
                {
                    SendJson(stream, 502, new Dictionary<string, object> {
                        { "error", "Connected image generation failed: " + ex.Message }
                    });
                    return;
                }
            }

            int seed = Math.Abs((prompt + "|" + style + "|" + aspectRatio).GetHashCode());
            SendJson(stream, 200, new Dictionary<string, object> {
                { "mode", "demo" },
                { "provider", "Thozhan Studio Canvas (Demo Placeholder)" },
                { "prompt", prompt },
                { "style", style },
                { "aspectRatio", aspectRatio },
                { "seed", seed }
            });
        }

        private static void HandleResearchTool(SimpleRequest req, NetworkStream stream)
        {
            var body = ParseJsonBody(req);
            string topic = GetStr(body, "topic", "Artificial Intelligence");
            string depth = GetStr(body, "depth", "deep");
            ModelBinding binding = ResolveModel("thozhan-smart");

            var sources = new List<Dictionary<string, object>>();
            string liveContext = "";

            try
            {
                JavaScriptSerializer jss = new JavaScriptSerializer();
                string wikiUrl = "https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=" + Uri.EscapeDataString(topic) + "&format=json&srlimit=4";
                HttpWebRequest http = (HttpWebRequest)WebRequest.Create(wikiUrl);
                http.Timeout = 4000;
                http.UserAgent = "ThozhanAI/1.0";
                using (HttpWebResponse resp = (HttpWebResponse)http.GetResponse())
                using (StreamReader sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                {
                    var parsed = jss.Deserialize<Dictionary<string, object>>(sr.ReadToEnd());
                    var query = parsed["query"] as Dictionary<string, object>;
                    var search = query["search"] as ArrayList;
                    foreach (object item in search)
                    {
                        var m = item as Dictionary<string, object>;
                        string title = GetStr(m, "title", "");
                        string snippet = Regex.Replace(GetStr(m, "snippet", ""), "<.*?>", "");
                        string pageUrl = "https://en.wikipedia.org/wiki/" + Uri.EscapeDataString(title.Replace(" ", "_"));
                        sources.Add(new Dictionary<string, object> {
                            { "title", title + " — Wikipedia" },
                            { "url", pageUrl },
                            { "domain", "en.wikipedia.org" },
                            { "snippet", snippet },
                            { "type", "Live Web Source" }
                        });
                        liveContext += "- " + title + ": " + snippet + "\n";
                    }
                }
            }
            catch { }

            if (sources.Count == 0)
            {
                string slug = Regex.Replace(topic.ToLowerInvariant(), @"[^a-z0-9]+", "-").Trim('-');
                sources.Add(new Dictionary<string, object> {
                    { "title", topic + ": Comprehensive Overview & Technical Brief" },
                    { "url", "https://en.wikipedia.org/wiki/" + Uri.EscapeDataString(topic.Replace(" ", "_")) },
                    { "domain", "en.wikipedia.org" },
                    { "snippet", "Foundational background, core terminology, and historical evolution of " + topic + "." },
                    { "type", "Demo Reference" }
                });
                sources.Add(new Dictionary<string, object> {
                    { "title", "Recent Advances & Benchmarks in " + topic },
                    { "url", "https://arxiv.org/search/?query=" + Uri.EscapeDataString(topic) + "&searchtype=all" },
                    { "domain", "arxiv.org" },
                    { "snippet", "Survey of peer-reviewed methodologies, emerging architectures, and open research questions around " + slug + "." },
                    { "type", "Demo Reference" }
                });
                sources.Add(new Dictionary<string, object> {
                    { "title", "Industry Adoption & Practical Playbook for " + topic },
                    { "url", "https://scholar.google.com/scholar?q=" + Uri.EscapeDataString(topic) },
                    { "domain", "scholar.google.com" },
                    { "snippet", "Comparative analysis of real-world applications, risks, and implementation patterns." },
                    { "type", "Demo Reference" }
                });
            }

            if (binding.Connected)
            {
                string prompt = string.Format(
                    "Conduct a {0} research synthesis on the topic: \"{1}\".\n"
                    + "Organize the report into clean Markdown sections: ## Executive Summary, ## Key Findings, ## Deep Analysis & Trends, ## Risks & Open Questions, and ## Actionable Takeaways.\n"
                    + (string.IsNullOrEmpty(liveContext) ? "" : "Incorporate these live retrieved snippets:\n" + liveContext),
                    depth, topic);

                MemoryStream ms = new MemoryStream();
                JavaScriptSerializer jss = new JavaScriptSerializer();
                try
                {
                    StreamConnectedProvider(binding, "You are Thozhan Web Research, a rigorous research analyst.", new List<Dictionary<string, string>> {
                        new Dictionary<string, string> { { "role", "user" }, { "content", prompt } }
                    }, ms, jss);

                    string rawSse = Encoding.UTF8.GetString(ms.ToArray());
                    StringBuilder sb = new StringBuilder();
                    foreach (string line in rawSse.Split('\n'))
                    {
                        if (!line.StartsWith("data: ")) continue;
                        var ev = jss.Deserialize<Dictionary<string, object>>(line.Substring(6));
                        sb.Append(GetStr(ev, "delta", ""));
                    }

                    SendJson(stream, 200, new Dictionary<string, object> {
                        { "mode", "connected" },
                        { "provider", binding.ProviderName },
                        { "topic", topic },
                        { "depth", depth },
                        { "sources", sources },
                        { "report", sb.ToString() }
                    });
                    return;
                }
                catch (Exception ex)
                {
                    SendJson(stream, 502, new Dictionary<string, object> { { "error", ex.Message } });
                    return;
                }
            }

            string report = "## Executive Summary\n"
                + "**" + topic + "** represents a rapidly evolving domain where foundational principles meet modern automation, scalability, and real-world adoption.\n\n"
                + "## Key Findings\n"
                + "- **Core Drivers:** Demand for higher efficiency, lower latency, and verifiable quality is accelerating innovation around **" + topic + "**.\n"
                + "- **Architecture & Workflow Shift:** Teams are moving from fragmented point solutions toward integrated, observable systems.\n"
                + "- **Quality & Governance:** Clear evaluation benchmarks and human-in-the-loop review remain decisive differentiators.\n\n"
                + "## Structured Analysis\n"
                + "### 1. Opportunities & Strengths\n"
                + "Organizations adopting structured practices around " + topic + " see faster iteration cycles and compounding knowledge reuse.\n\n"
                + "### 2. Challenges & Trade-offs\n"
                + "Key bottlenecks include integration complexity, cost predictability at scale, and reliable verification against edge cases.\n\n"
                + "## Actionable Takeaways\n"
                + "1. Define measurable baselines before scaling.\n"
                + "2. Pair primary sources with reproducible validation.\n"
                + "3. Revisit tooling quarterly as capabilities evolve.\n\n"
                + "_Generated in Demo Placeholder mode. Connect an AI provider key in `.env` for live AI research synthesis._";

            SendJson(stream, 200, new Dictionary<string, object> {
                { "mode", "demo" },
                { "provider", "Demo Research Synthesizer" },
                { "topic", topic },
                { "depth", depth },
                { "sources", sources },
                { "report", report }
            });
        }

        private static void HandleDocumentTool(SimpleRequest req, NetworkStream stream)
        {
            var body = ParseJsonBody(req);
            string action = GetStr(body, "action", "summarize");
            string fileName = GetStr(body, "fileName", "document.txt");
            string docText = GetStr(body, "documentText", "");
            string question = GetStr(body, "question", "");
            string modelId = GetStr(body, "modelId", "thozhan-smart");

            if (docText.Length > 24000) docText = docText.Substring(0, 24000) + "\n...[truncated]";
            ModelBinding binding = ResolveModel(modelId);

            InitSseHeaders(stream);
            JavaScriptSerializer jss = new JavaScriptSerializer();

            try
            {
                WriteSseEvent(stream, jss, new Dictionary<string, object> {
                    { "meta", new Dictionary<string, object> {
                        { "mode", binding.Connected ? "connected" : "demo" },
                        { "provider", binding.ProviderName }
                    }}
                });

                if (binding.Connected)
                {
                    string instruction = "Document Name: " + fileName + "\nAction: " + action + "\n"
                        + (string.IsNullOrEmpty(question) ? "" : "User Question: " + question + "\n")
                        + "\nDocument Content:\n\"\"\"\n" + docText + "\n\"\"\"\n\n"
                        + "Provide a clear, well-structured Markdown response grounded strictly in the document content.";
                    StreamConnectedProvider(binding, "You are Thozhan Document AI. Analyze uploaded documents accurately and clearly.", new List<Dictionary<string, string>> {
                        new Dictionary<string, string> { { "role", "user" }, { "content", instruction } }
                    }, stream, jss);
                }
                else
                {
                    string demoDocReply = BuildDemoDocumentReply(action, fileName, docText, question);
                    StreamTextTokens(demoDocReply, 12, stream, jss);
                }

                WriteSseEvent(stream, jss, new Dictionary<string, object> {
                    { "done", true },
                    { "mode", binding.Connected ? "connected" : "demo" },
                    { "provider", binding.ProviderName }
                });
            }
            catch (Exception ex)
            {
                try { WriteSseEvent(stream, jss, new Dictionary<string, object> { { "error", ex.Message } }); } catch { }
            }
        }

        private static string BuildDemoDocumentReply(string action, string fileName, string docText, string question)
        {
            string[] lines = Regex.Split(docText ?? "", @"\r?\n");
            var nonEmpty = new List<string>();
            foreach (string l in lines)
            {
                string t = l.Trim();
                if (t.Length > 15) nonEmpty.Add(t);
            }
            int wordCount = Regex.Matches(docText ?? "", @"\b\w+\b").Count;
            string preview1 = nonEmpty.Count > 0 ? Truncate(nonEmpty[0], 180) : "No readable text found.";
            string preview2 = nonEmpty.Count > 1 ? Truncate(nonEmpty[1], 180) : "";
            string preview3 = nonEmpty.Count > 2 ? Truncate(nonEmpty[nonEmpty.Count - 1], 180) : "";

            if (action == "qa" && !string.IsNullOrWhiteSpace(question))
            {
                var keywords = Regex.Matches(question.ToLowerInvariant(), @"[a-z0-9]{4,}");
                var matches = new List<string>();
                foreach (string l in nonEmpty)
                {
                    string ll = l.ToLowerInvariant();
                    int score = 0;
                    foreach (Match k in keywords) if (ll.Contains(k.Value)) score++;
                    if (score > 0) matches.Add(l);
                    if (matches.Count >= 3) break;
                }
                string evidence = matches.Count > 0
                    ? string.Join("\n- ", matches.ConvertAll(m => Truncate(m, 200)).ToArray())
                    : preview1;

                return "### Answer from `" + fileName + "`\n\n"
                    + "**Question:** " + question + "\n\n"
                    + "Based on the extracted passages (" + wordCount + " words indexed), here are the most relevant findings:\n\n"
                    + "- " + evidence + "\n\n"
                    + "_Demo Placeholder extraction: connect an OpenAI, Gemini, or Anthropic API key in `.env` for deep semantic synthesis._";
            }

            if (action == "extract")
            {
                var numbers = Regex.Matches(docText ?? "", @"\b(?:\d{4}|\d+%|\$\d[\d,.]*)\b");
                var numList = new List<string>();
                foreach (Match m in numbers) { if (!numList.Contains(m.Value)) numList.Add(m.Value); if (numList.Count >= 8) break; }

                return "### Extracted Key Information — `" + fileName + "`\n\n"
                    + "- **Document Volume:** ~" + wordCount + " words across " + lines.Length + " lines\n"
                    + "- **Detected Metrics / Dates / Figures:** " + (numList.Count > 0 ? string.Join(", ", numList.ToArray()) : "None explicitly formatted") + "\n"
                    + "- **Primary Highlight:** " + preview1 + "\n"
                    + (string.IsNullOrEmpty(preview2) ? "" : "- **Secondary Highlight:** " + preview2 + "\n")
                    + "\n_Demo Placeholder mode active._";
            }

            if (action == "notes")
            {
                return "### Structured Study & Executive Notes — `" + fileName + "`\n\n"
                    + "#### Section 1: Core Premise\n"
                    + "- " + preview1 + "\n\n"
                    + "#### Section 2: Supporting Points\n"
                    + (string.IsNullOrEmpty(preview2) ? "- Document focuses on concise thematic points.\n" : "- " + preview2 + "\n")
                    + (string.IsNullOrEmpty(preview3) ? "" : "- " + preview3 + "\n")
                    + "\n#### Review Checklist\n"
                    + "- [ ] Verify key assumptions against primary metrics\n"
                    + "- [ ] Highlight open questions for follow-up\n";
            }

            if (action == "explain")
            {
                return "### Plain-Language Concept Breakdown — `" + fileName + "`\n\n"
                    + "1. **The Big Picture:** At its core, this document addresses: *" + preview1 + "*\n"
                    + "2. **Why It Matters:** Understanding the core relationships in `" + fileName + "` helps turn raw information into clear decisions.\n"
                    + "3. **Mental Model:** Think of the document as a funnel — opening with context, layering evidence, and ending with actionable conclusions.\n";
            }

            return "### Document Summary — `" + fileName + "`\n\n"
                + "**Overview:** Indexed **" + wordCount + " words** from `" + fileName + "`.\n\n"
                + "- **Opening Focus:** " + preview1 + "\n"
                + (string.IsNullOrEmpty(preview2) ? "" : "- **Key Detail:** " + preview2 + "\n")
                + (string.IsNullOrEmpty(preview3) ? "" : "- **Closing Point:** " + preview3 + "\n\n")
                + "Ask any specific question below, or use **Extract Key Info**, **Generate Notes**, or **Explain Concepts**!";
        }

        private static void HandleCodeTool(SimpleRequest req, NetworkStream stream)
        {
            var body = ParseJsonBody(req);
            string mode = GetStr(body, "action", "generate");
            string language = GetStr(body, "language", "TypeScript");
            string codeInput = GetStr(body, "code", "");
            string promptInput = GetStr(body, "prompt", "");
            string modelId = GetStr(body, "modelId", "thozhan-reasoning");

            ModelBinding binding = ResolveModel(modelId);
            InitSseHeaders(stream);
            JavaScriptSerializer jss = new JavaScriptSerializer();

            try
            {
                WriteSseEvent(stream, jss, new Dictionary<string, object> {
                    { "meta", new Dictionary<string, object> {
                        { "mode", binding.Connected ? "connected" : "demo" },
                        { "provider", binding.ProviderName }
                    }}
                });

                if (binding.Connected)
                {
                    string sys = "You are Thozhan Code Assistant, an expert software architect. Use clean fenced code blocks with the target language.";
                    string userPrompt = string.Format("Task: {0}\nLanguage: {1}\nInstructions: {2}\n\nCode Context:\n```\n{3}\n```", mode, language, promptInput, codeInput);
                    StreamConnectedProvider(binding, sys, new List<Dictionary<string, string>> {
                        new Dictionary<string, string> { { "role", "user" }, { "content", userPrompt } }
                    }, stream, jss);
                }
                else
                {
                    string langTag = language.ToLowerInvariant().Replace("#", "sharp").Replace("++", "cpp");
                    string reply = "";
                    if (mode == "debug")
                    {
                        reply = "### Bug Diagnosis (`" + language + "`)\n\n"
                            + "1. **Potential Root Cause:** Check for unvalidated null/undefined inputs, off-by-one boundaries, or unhandled async rejections.\n"
                            + "2. **Hardened Fix:**\n\n```" + langTag + "\n"
                            + (string.IsNullOrWhiteSpace(codeInput) ? "// Guarded implementation\nfunction safeExecute(input) {\n  if (!input) throw new Error('Input required');\n  return input;\n}" : codeInput.Trim())
                            + "\n```\n\n"
                            + "3. **Verification Tip:** Add a boundary unit test covering empty, null, and malformed payloads.\n";
                    }
                    else if (mode == "explain")
                    {
                        reply = "### Code Walkthrough (`" + language + "`)\n\n"
                            + "- **Purpose:** Evaluates the input state, transforms data deterministically, and returns a structured result.\n"
                            + "- **Complexity:** Runs linearly relative to input size unless nested loops are present.\n"
                            + "- **Maintainability:** Consider extracting pure helpers and adding explicit error handling.\n";
                    }
                    else
                    {
                        reply = "### Generated `" + language + "` Solution\n\n"
                            + "Prompt: *" + (string.IsNullOrWhiteSpace(promptInput) ? "Clean utility implementation" : promptInput) + "*\n\n"
                            + "```" + langTag + "\n"
                            + BuildSampleCodeForLang(language)
                            + "\n```\n\n"
                            + "_Demo Placeholder mode active. Connect an AI key in `.env` for custom live code generation._";
                    }
                    StreamTextTokens(reply, 10, stream, jss);
                }

                WriteSseEvent(stream, jss, new Dictionary<string, object> {
                    { "done", true },
                    { "mode", binding.Connected ? "connected" : "demo" },
                    { "provider", binding.ProviderName }
                });
            }
            catch (Exception ex)
            {
                try { WriteSseEvent(stream, jss, new Dictionary<string, object> { { "error", ex.Message } }); } catch { }
            }
        }

        private static string BuildSampleCodeForLang(string language)
        {
            string l = (language ?? "").ToLowerInvariant();
            if (l.Contains("python"))
                return "def process_request(payload: dict) -> dict:\n    \"\"\"Process incoming request with validation.\"\"\"\n    if not payload:\n        raise ValueError(\"Payload cannot be empty\")\n    return {\"status\": \"ok\", \"items\": len(payload)}";
            if (l.Contains("rust"))
                return "pub fn normalize_score(value: f64, max: f64) -> Result<f64, &'static str> {\n    if max <= 0.0 { return Err(\"max must be positive\"); }\n    Ok((value / max).clamp(0.0, 1.0))\n}";
            if (l.Contains("go"))
                return "package main\n\nimport \"fmt\"\n\nfunc HealthCheck(service string) string {\n    return fmt.Sprintf(\"%s: healthy\", service)\n}";
            if (l.Contains("sql"))
                return "WITH recent_sessions AS (\n  SELECT user_id, COUNT(*) AS sessions\n  FROM chat_sessions\n  WHERE created_at >= CURRENT_DATE - INTERVAL '7 days'\n  GROUP BY user_id\n)\nSELECT * FROM recent_sessions ORDER BY sessions DESC;";
            return "export function buildThozhanPipeline<T>(items: T[], transform: (item: T) => T): T[] {\n  if (!Array.isArray(items)) return [];\n  return items.map(transform);\n}";
        }

        private static void ServeStatic(string urlPath, NetworkStream stream)
        {
            string rel = (urlPath ?? "/").TrimStart('/');
            if (string.IsNullOrEmpty(rel)) rel = "index.html";
            rel = rel.Replace('/', Path.DirectorySeparatorChar);

            string fullPath = Path.GetFullPath(Path.Combine(PublicDir, rel));
            string publicRoot = Path.GetFullPath(PublicDir);
            if (!fullPath.StartsWith(publicRoot, StringComparison.OrdinalIgnoreCase))
            {
                WriteResponse(stream, 403, "Forbidden", "text/plain", Encoding.UTF8.GetBytes("Forbidden"));
                return;
            }

            if (!File.Exists(fullPath))
            {
                if (!Path.HasExtension(fullPath))
                {
                    fullPath = Path.Combine(publicRoot, "index.html");
                }
                else
                {
                    WriteResponse(stream, 404, "Not Found", "text/plain", Encoding.UTF8.GetBytes("Not Found"));
                    return;
                }
            }

            byte[] bytes = File.ReadAllBytes(fullPath);
            WriteResponse(stream, 200, "OK", GetMimeType(Path.GetExtension(fullPath)), bytes);
        }

        private static string GetMimeType(string ext)
        {
            switch ((ext ?? "").ToLowerInvariant())
            {
                case ".html": return "text/html; charset=utf-8";
                case ".css": return "text/css; charset=utf-8";
                case ".js":
                case ".mjs": return "application/javascript; charset=utf-8";
                case ".json": return "application/json; charset=utf-8";
                case ".svg": return "image/svg+xml";
                case ".png": return "image/png";
                case ".jpg":
                case ".jpeg": return "image/jpeg";
                case ".ico": return "image/x-icon";
                default: return "application/octet-stream";
            }
        }

        private static void SendJson(NetworkStream stream, int status, object payload)
        {
            JavaScriptSerializer jss = new JavaScriptSerializer();
            jss.MaxJsonLength = 20 * 1024 * 1024;
            string json = jss.Serialize(payload);
            WriteResponse(stream, status, status == 200 ? "OK" : "Error", "application/json; charset=utf-8", Encoding.UTF8.GetBytes(json));
        }

        private static void WriteResponse(NetworkStream stream, int statusCode, string reason, string contentType, byte[] body)
        {
            string headers = string.Format(
                "HTTP/1.1 {0} {1}\r\n" +
                "Content-Type: {2}\r\n" +
                "Content-Length: {3}\r\n" +
                "Connection: close\r\n" +
                "X-Content-Type-Options: nosniff\r\n" +
                "Referrer-Policy: strict-origin-when-cross-origin\r\n\r\n",
                statusCode, reason, contentType, body.Length);
            byte[] hb = Encoding.ASCII.GetBytes(headers);
            stream.Write(hb, 0, hb.Length);
            if (body.Length > 0) stream.Write(body, 0, body.Length);
            stream.Flush();
        }
    }
}
