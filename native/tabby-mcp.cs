// Cầu nối MCP đứng ngoài thư mục cài Tabby. CHỈ CLAUDE sửa file này (chuyển token).
//
// Claude Desktop và các agent chỉ chạy MCP kiểu stdio, và không tự chạy lại một cầu nối đã chết. Bộ cài
// cập nhật đóng mọi tiến trình trong thư mục cài, nên cầu nối cũ (`Tabby.exe --mcp-stdio`) chết theo mỗi
// lần cập nhật. File này được app chép ra `<userData>\mcp\tabby-mcp.exe` nên vẫn sống (docs/plans/cau-noi-mcp-rieng.md).
//
// - Không mở cửa sổ. Token đọc từ `<userData>\data.db` (chỉ đọc), gửi tới 127.0.0.1.
//   KHÔNG BAO GIỜ in token ra stdout, stderr hay log.
// - Tabby đang tắt: vẫn trả lời initialize, tools/list, ping; Tabby mở lên thì báo tools/list_changed.
// - Biên dịch bằng csc.exe có sẵn trong Windows (.NET Framework 4, C# 5): scripts/build/bridge.mjs.
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

[assembly: AssemblyTitle("Tabby MCP bridge")]
[assembly: AssemblyProduct("Tabby")]

/// <summary>Tabby không nhận được request. Message là câu cố định, không chứa token.</summary>
class UnavailableException : Exception
{
    /// <summary>true: request chắc chắn chưa tới Tabby, chờ Tabby mở lại rồi gửi lại được.</summary>
    public readonly bool CanRetry;
    public UnavailableException(string message, bool canRetry) : base(message) { CanRetry = canRetry; }
}

class Config
{
    public int Port;
    public string Token;
}

/// <summary>Đọc bảng settings bằng SQLite có sẵn trong Windows.</summary>
static class Db
{
    const string Dll = "winsqlite3.dll";
    const int Ok = 0, Row = 100, OpenReadOnly = 1;

    [DllImport(Dll, CallingConvention = CallingConvention.StdCall)]
    static extern int sqlite3_open_v2(byte[] file, out IntPtr db, int flags, IntPtr vfs);
    [DllImport(Dll, CallingConvention = CallingConvention.StdCall)]
    static extern int sqlite3_busy_timeout(IntPtr db, int ms);
    [DllImport(Dll, CallingConvention = CallingConvention.StdCall, CharSet = CharSet.Unicode)]
    static extern int sqlite3_prepare16_v2(IntPtr db, string sql, int bytes, out IntPtr stmt, IntPtr tail);
    [DllImport(Dll, CallingConvention = CallingConvention.StdCall)]
    static extern int sqlite3_step(IntPtr stmt);
    [DllImport(Dll, CallingConvention = CallingConvention.StdCall)]
    static extern IntPtr sqlite3_column_text16(IntPtr stmt, int column);
    [DllImport(Dll, CallingConvention = CallingConvention.StdCall)]
    static extern int sqlite3_finalize(IntPtr stmt);
    [DllImport(Dll, CallingConvention = CallingConvention.StdCall)]
    static extern int sqlite3_close(IntPtr db);

    public static Dictionary<string, string> ReadMcpSettings(string path)
    {
        if (!File.Exists(path)) throw new UnavailableException(Text.NoData, false);
        IntPtr db;
        int code = sqlite3_open_v2(Encoding.UTF8.GetBytes(path + "\0"), out db, OpenReadOnly, IntPtr.Zero);
        try
        {
            if (code != Ok) throw new UnavailableException(Text.NoData, false);
            sqlite3_busy_timeout(db, 2000);
            var values = new Dictionary<string, string>();
            IntPtr stmt;
            const string sql =
                "SELECT key, value FROM settings WHERE key IN ('mcp.enabled', 'mcp.port', 'mcp.token')";
            if (sqlite3_prepare16_v2(db, sql, -1, out stmt, IntPtr.Zero) != Ok) return values;
            try
            {
                while (sqlite3_step(stmt) == Row)
                {
                    values[Marshal.PtrToStringUni(sqlite3_column_text16(stmt, 0))] =
                        Marshal.PtrToStringUni(sqlite3_column_text16(stmt, 1)) ?? "";
                }
            }
            finally { sqlite3_finalize(stmt); }
            return values;
        }
        finally { sqlite3_close(db); }
    }
}

/// <summary>Cùng câu chữ với src/main/mcp/stdio-bridge.ts (test giữ hai nơi khớp nhau).</summary>
static class Text
{
    public const string NoData =
        "Tabby has no data on this machine yet: install and open Tabby, then turn on \"MCP cho AI\".";
    public const string McpOff =
        "MCP is turned off in Tabby: open Tabby → \"MCP cho AI\" and tick \"Bật MCP server\".";
    public const string NotRunning =
        "Tabby is not running (or its MCP server is not listening): open Tabby and keep it running.";
    public const string Locked =
        "Tabby is not running or has not been unlocked yet: open Tabby and enter your PIN.";
    public const string BadToken =
        "Tabby rejected the bridge (the token changed or the port is used by another program): open Tabby → \"MCP cho AI\" and check the server state.";
    public const string Lost =
        "Tabby closed while it was handling this request (it may be updating). The action may or may not have been done: check before trying again.";
    public const string Instructions =
        "Tabby runs many web accounts side by side. It was not running when this session started, so it has no tools yet: ask the user to open Tabby, then its tools appear. They include download_video: use it, not a browser, to download a video from a link.";
}

static class Program
{
    const int DefaultPort = 47821;
    /// <summary>Vừa mất Tabby trong khoảng này thì chờ nó mở lại (đang cập nhật), lâu hơn thì báo lỗi ngay.</summary>
    static readonly TimeSpan RecentlyOnline = TimeSpan.FromMinutes(2);
    static readonly TimeSpan RestartWait = TimeSpan.FromSeconds(45);

    static string dbPath;
    static readonly object writeLock = new object();
    static Stream stdout;
    static long lastOnlineTicks;
    /// <summary>1: agent đang giữ danh sách tool cũ hoặc trống, báo lại khi Tabby mở.</summary>
    static int toolsStale;
    static volatile bool initialized;

    static int Main()
    {
        string home = Path.GetDirectoryName(Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location));
        dbPath = Path.Combine(home, "data.db");
        ServicePointManager.DefaultConnectionLimit = 64;
        ServicePointManager.Expect100Continue = false;
        ThreadPool.SetMinThreads(16, 16);
        stdout = Console.OpenStandardOutput();
        var watcher = new Thread(WatchForTabby);
        watcher.IsBackground = true;
        watcher.Start();

        var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
        string line;
        while ((line = input.ReadLine()) != null)
        {
            if (line.Trim().Length == 0) continue;
            string message = line;
            // initialize phải xong trước khi nhận tin sau; phần còn lại chạy song song.
            if (MethodOf(message) == "initialize") Handle(message);
            else ThreadPool.QueueUserWorkItem(delegate { Handle(message); });
        }
        return 0;
    }

    static JavaScriptSerializer Json()
    {
        var json = new JavaScriptSerializer();
        json.MaxJsonLength = int.MaxValue;
        return json;
    }

    static Dictionary<string, object> Parse(string message)
    {
        try { return Json().DeserializeObject(message) as Dictionary<string, object>; }
        catch (Exception) { return null; }
    }

    static string MethodOf(string message)
    {
        var m = Parse(message);
        object method;
        return m != null && m.TryGetValue("method", out method) ? method as string : null;
    }

    static void Handle(string message)
    {
        object id = null;
        string method = null;
        Dictionary<string, object> parsed = null;
        try
        {
            parsed = Parse(message);
            if (parsed != null)
            {
                object value;
                if (parsed.TryGetValue("method", out value)) method = value as string;
                parsed.TryGetValue("id", out id);
            }
            if (method == "notifications/initialized") initialized = true;
            string reply = ForwardWithWait(message, method);
            if (reply.Length > 0) Write(reply);
        }
        catch (UnavailableException e)
        {
            Log(e.Message);
            Interlocked.Exchange(ref toolsStale, 1);
            if (method == null || id == null) return;
            Write(OfflineReply(id, method, parsed, e.Message));
        }
        catch (Exception e)
        {
            // Chỉ ghi loại lỗi: nội dung lỗi có thể chứa dữ liệu của request.
            Log("unexpected error: " + e.GetType().Name);
            if (method != null && id != null) Write(ErrorReply(id, Text.Lost));
        }
    }

    static string ForwardWithWait(string message, string method)
    {
        bool answersOffline = method == "initialize" || method == "tools/list" || method == "ping";
        DateTime deadline = DateTime.UtcNow + RestartWait;
        while (true)
        {
            try
            {
                string reply = Post(ReadConfig(), message);
                Interlocked.Exchange(ref lastOnlineTicks, DateTime.UtcNow.Ticks);
                return reply;
            }
            catch (UnavailableException e)
            {
                var lastOnline = new DateTime(Interlocked.Read(ref lastOnlineTicks), DateTimeKind.Utc);
                bool restarting = deadline - RestartWait - lastOnline < RecentlyOnline;
                if (!e.CanRetry || answersOffline || !restarting || DateTime.UtcNow > deadline) throw;
                Interlocked.Exchange(ref toolsStale, 1);
            }
            Thread.Sleep(500);
        }
    }

    /// <summary>Đọc lại mỗi lần gửi: app có thể mở sau cầu nối, hoặc người dùng tạo mã mới.</summary>
    static Config ReadConfig()
    {
        var settings = Db.ReadMcpSettings(dbPath);
        string value;
        // Giống McpController.enabled: chưa từng đặt là bật sẵn, chỉ '0' mới là tắt.
        if (settings.TryGetValue("mcp.enabled", out value) && value == "0")
            throw new UnavailableException(Text.McpOff, false);
        string token;
        // Token chữ thường chỉ có khi app đang chạy và đã mở khóa.
        if (!settings.TryGetValue("mcp.token", out token) || token.Length == 0)
            throw new UnavailableException(Text.Locked, true);
        int port;
        if (!settings.TryGetValue("mcp.port", out value) || !int.TryParse(value, out port) ||
            port < 1024 || port > 65535) port = DefaultPort;
        return new Config { Port = port, Token = token };
    }

    static string Post(Config config, string message)
    {
        var request = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + config.Port + "/mcp");
        request.Method = "POST";
        // Không đi qua proxy của Windows. Không giữ kết nối: kết nối cũ của lần chạy trước làm request hỏng lưng chừng.
        request.Proxy = null;
        request.KeepAlive = false;
        request.AllowAutoRedirect = false;
        request.Timeout = Timeout.Infinite;
        request.ReadWriteTimeout = Timeout.Infinite;
        request.ContentType = "application/json";
        request.Accept = "application/json, text/event-stream";
        request.Headers["Authorization"] = "Bearer " + config.Token;
        byte[] body = Encoding.UTF8.GetBytes(message);
        request.ContentLength = body.Length;
        try
        {
            using (Stream s = request.GetRequestStream()) s.Write(body, 0, body.Length);
            using (var response = (HttpWebResponse)request.GetResponse())
            using (var reader = new StreamReader(response.GetResponseStream(), Encoding.UTF8))
                return OneLine(reader.ReadToEnd());
        }
        catch (WebException e)
        {
            var response = e.Response as HttpWebResponse;
            if (response != null)
            {
                int status = (int)response.StatusCode;
                response.Close();
                if (status == 401 || status == 403) throw new UnavailableException(Text.BadToken, false);
                throw new UnavailableException("Tabby answered with HTTP " + status + ".", false);
            }
            if (e.Status == WebExceptionStatus.ConnectFailure)
                throw new UnavailableException(Text.NotRunning, true);
            throw new UnavailableException(Text.Lost, false);
        }
        catch (IOException) { throw new UnavailableException(Text.Lost, false); }
    }

    /// <summary>Mỗi tin stdio là một dòng; xuống dòng trong JSON chỉ là khoảng trắng.</summary>
    static string OneLine(string text)
    {
        return text.Replace('\r', ' ').Replace('\n', ' ').Trim();
    }

    static string OfflineReply(object id, string method, Dictionary<string, object> message, string reason)
    {
        if (method == "ping") return ResultReply(id, new Dictionary<string, object>());
        if (method == "tools/list")
        {
            var list = new Dictionary<string, object>();
            list["tools"] = new object[0];
            return ResultReply(id, list);
        }
        if (method != "initialize") return ErrorReply(id, reason);

        object version = "2025-06-18";
        object raw;
        if (message.TryGetValue("params", out raw))
        {
            var p = raw as Dictionary<string, object>;
            object asked;
            if (p != null && p.TryGetValue("protocolVersion", out asked) && asked is string) version = asked;
        }
        var tools = new Dictionary<string, object>();
        tools["listChanged"] = true;
        var capabilities = new Dictionary<string, object>();
        capabilities["tools"] = tools;
        var info = new Dictionary<string, object>();
        info["name"] = "tabby";
        info["version"] = "0.0.0";
        var result = new Dictionary<string, object>();
        result["protocolVersion"] = version;
        result["capabilities"] = capabilities;
        result["serverInfo"] = info;
        result["instructions"] = Text.Instructions;
        return ResultReply(id, result);
    }

    static string ResultReply(object id, object result)
    {
        var reply = new Dictionary<string, object>();
        reply["jsonrpc"] = "2.0";
        reply["id"] = id;
        reply["result"] = result;
        return Json().Serialize(reply);
    }

    static string ErrorReply(object id, string text)
    {
        var error = new Dictionary<string, object>();
        error["code"] = -32000;
        error["message"] = text;
        var reply = new Dictionary<string, object>();
        reply["jsonrpc"] = "2.0";
        reply["id"] = id;
        reply["error"] = error;
        return Json().Serialize(reply);
    }

    /// <summary>Tabby mở lại sau khi vắng: báo agent đọc lại danh sách tool (bản mới có thể thêm tool).</summary>
    static void WatchForTabby()
    {
        while (true)
        {
            Thread.Sleep(1000);
            if (!initialized) continue;
            if (toolsStale == 0)
            {
                // Tabby vừa tắt mà agent chưa gọi gì: vẫn nhớ để báo khi mở lại.
                if (Interlocked.Read(ref lastOnlineTicks) != 0 && !Listening())
                    Interlocked.Exchange(ref toolsStale, 1);
                continue;
            }
            if (!Listening()) continue;
            Interlocked.Exchange(ref toolsStale, 0);
            Interlocked.Exchange(ref lastOnlineTicks, DateTime.UtcNow.Ticks);
            Write("{\"jsonrpc\":\"2.0\",\"method\":\"notifications/tools/list_changed\"}");
        }
    }

    static bool Listening()
    {
        try
        {
            Config config = ReadConfig();
            using (var client = new TcpClient()) client.Connect(IPAddress.Loopback, config.Port);
            return true;
        }
        catch (Exception) { return false; }
    }

    static void Write(string line)
    {
        byte[] bytes = Encoding.UTF8.GetBytes(line + "\n");
        lock (writeLock)
        {
            stdout.Write(bytes, 0, bytes.Length);
            stdout.Flush();
        }
    }

    static void Log(string text)
    {
        byte[] bytes = Encoding.UTF8.GetBytes("[tabby bridge] " + text + "\n");
        try { using (Stream err = Console.OpenStandardError()) err.Write(bytes, 0, bytes.Length); }
        catch (Exception) { }
    }
}
