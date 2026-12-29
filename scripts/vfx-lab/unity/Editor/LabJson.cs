using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;

namespace Lab
{
    /// <summary>
    /// Writes plain values (text, numbers, true/false, lists, ordered
    /// dictionaries) as indented JSON, and saves it as UTF-8 without a BOM,
    /// which is what Orbit reads. Null values are left out, never written.
    /// </summary>
    public static class LabJson
    {
        /// <summary>A JSON object that keeps its keys in the order they were added.</summary>
        public sealed class Obj : List<KeyValuePair<string, object>>
        {
            public void Add(string key, object value) => Add(new KeyValuePair<string, object>(key, value));
        }

        public static void Save(string path, object value)
        {
            var text = new StringBuilder();
            Write(text, value, 0);
            text.Append('\n');
            File.WriteAllText(path, text.ToString(), new UTF8Encoding(false));
        }

        static void Write(StringBuilder s, object value, int depth)
        {
            switch (value)
            {
                case string text:
                    Quote(s, text);
                    break;
                case bool b:
                    s.Append(b ? "true" : "false");
                    break;
                case int or long:
                    s.Append(System.Convert.ToString(value, CultureInfo.InvariantCulture));
                    break;
                case float or double:
                    s.Append(System.Convert.ToDouble(value).ToString("0.###", CultureInfo.InvariantCulture));
                    break;
                case IEnumerable<KeyValuePair<string, object>> map:
                    Object(s, map, depth);
                    break;
                case IEnumerable list:
                    Array(s, list, depth);
                    break;
                default:
                    throw new System.ArgumentException($"cannot write {value?.GetType()} as JSON");
            }
        }

        static void Object(StringBuilder s, IEnumerable<KeyValuePair<string, object>> map, int depth)
        {
            s.Append('{');
            var first = true;
            foreach (var (key, value) in map)
            {
                if (value == null) continue;
                s.Append(first ? "\n" : ",\n").Append(' ', (depth + 1) * 2);
                Quote(s, key);
                s.Append(": ");
                Write(s, value, depth + 1);
                first = false;
            }
            if (!first) s.Append('\n').Append(' ', depth * 2);
            s.Append('}');
        }

        static void Array(StringBuilder s, IEnumerable list, int depth)
        {
            s.Append('[');
            var first = true;
            foreach (var value in list)
            {
                if (value == null) continue;
                s.Append(first ? "\n" : ",\n").Append(' ', (depth + 1) * 2);
                Write(s, value, depth + 1);
                first = false;
            }
            if (!first) s.Append('\n').Append(' ', depth * 2);
            s.Append(']');
        }

        static void Quote(StringBuilder s, string text)
        {
            s.Append('"');
            foreach (var c in text)
            {
                switch (c)
                {
                    case '"': s.Append("\\\""); break;
                    case '\\': s.Append("\\\\"); break;
                    case '\n': s.Append("\\n"); break;
                    case '\r': s.Append("\\r"); break;
                    case '\t': s.Append("\\t"); break;
                    default:
                        if (c < 0x20) s.Append("\\u").Append(((int)c).ToString("x4"));
                        else s.Append(c);
                        break;
                }
            }
            s.Append('"');
        }
    }
}
