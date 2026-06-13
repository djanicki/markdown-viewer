(function () {
    "use strict";

    function escapeHtml(text) {
        return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    function parseInline(text) {
        // Code spans (backtick)
        var parts = [];
        var regex = /`([^`\n]+)`/g;
        var lastIdx = 0;
        var match;
        while ((match = regex.exec(text)) !== null) {
            if (match.index > lastIdx) {
                parts.push(parseInlineText(text.slice(lastIdx, match.index)));
            }
            parts.push("<code>" + escapeHtml(match[1]) + "</code>");
            lastIdx = match.index + match[0].length;
        }
        if (lastIdx < text.length) {
            parts.push(parseInlineText(text.slice(lastIdx)));
        }
        return parts.join("");
    }

    function parseInlineText(text) {
        // Images ![alt](src)
        text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1">');
        // Links [text](url)
        text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
        // Bold + Italic ***text*** or ___text___
        text = text.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
        text = text.replace(/___(.+?)___/g, "<strong><em>$1</em></strong>");
        // Bold **text** or __text__
        text = text.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
        text = text.replace(/__(.+?)__/g, "<strong>$1</strong>");
        // Italic *text* or _text_
        text = text.replace(/\*(.+?)\*/g, "<em>$1</em>");
        text = text.replace(/(?<![a-zA-Z0-9])_([^_\n]+)_(?![a-zA-Z0-9])/g, "<em>$1</em>");
        // Strikethrough ~~text~~
        text = text.replace(/~~(.+?)~~/g, "<del>$1</del>");
        return text;
    }

    function parseList(lines, startIndex) {
        var result = { html: "", newIndex: startIndex };
        var isOrdered = lines[startIndex] && /^(\s*)(\d+)\.\s/.test(lines[startIndex]);
        if (!isOrdered) {
            if (!lines[startIndex] || !/^\s*[-+*]\s/.test(lines[startIndex])) return result;
        }

        var tag = isOrdered ? "ol" : "ul";
        var items = [];
        var i = startIndex;
        while (i < lines.length) {
            var line = lines[i];
            if (!line.trim()) {
                // Allow blank lines within lists only if followed by more list items
                if (i + 1 >= lines.length || !lines[i + 1].trim()) break;
                // check if next non-empty line continues the list
                var k = i + 1;
                while (k < lines.length && !lines[k].trim()) k++;
                if (k >= lines.length) break;
                var nextMatched = isOrdered ? /^\s*\d+\.\s/.test(lines[k]) : /^\s*[-+*]\s/.test(lines[k]);
                if (!nextMatched) break;
                i++;
                continue;
            }
            if (isOrdered ? !/^\s*\d+\.\s/.test(line) : !/^\s*[-+*]\s/.test(line)) break;
            var indent = line.match(/^(\s*)/)[1].length;
            // Only break on indentation when we encounter a different list type
            // (e.g., unordered items inside a ordered list) — same-type indented
            // items are added to the current list to avoid an infinite loop
            if (indent > 0 && isOrdered && /^\s*[-+*]\s/.test(line)) break;
            var content = isOrdered ? line.replace(/^\s*\d+\.\s/, "") : /^(\s*)[-+*]\s/.exec(line)[0].length > 0 ? line.replace(/^\s*[-+*]\s/, "") : line;
            content = content.trim();
            items.push("<li>" + parseInlineText(content) + "</li>");
            i++;
        }

        result.html = "<" + tag + ">" + items.join("") + "</" + tag + ">";
        result.newIndex = i;
        return result;
    }

    function parseMarkdown(src) {
        var lines = src.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
        var html = [];
        var i = 0;
        var inCodeBlock = false;
        var codeContent = "";
        var codeLang = "";

        while (i < lines.length) {
            var line = lines[i];

            // Fenced code block
            if (/^```/.test(line)) {
                if (!inCodeBlock) {
                    inCodeBlock = true;
                    codeContent = "";
                    codeLang = line.replace(/^```/, "").trim();
                    i++;
                    continue;
                } else {
                    inCodeBlock = false;
                    html.push('<pre><code' + (codeLang ? ' class="language-' + escapeHtml(codeLang) + '"' : "") + ">" + escapeHtml(codeContent.slice(0, -1)) + "</code></pre>");
                    codeContent = "";
                    i++;
                    continue;
                }
            }

            if (inCodeBlock) {
                codeContent += line + "\n";
                i++;
                continue;
            }

            // Blank lines between block elements can separate them
            if (!line.trim()) {
                i++;
                continue;
            }

            // Headings
            var headingMatch = /^#{1,6}\s+(.*)/.exec(line);
            if (headingMatch) {
                var level = headingMatch[1].match(/^({+)/) ? headingMatch[1].length : 1;
                var text = line.replace(/^#{1,6}\s+/, "").replace(/\s+#+\s*$/, "");
                html.push("<h" + Math.min(6, Math.max(1, line.match(/^#{1,6}/)[0].length) + 0) + ">" + parseInlineText(text) + "</h" + Math.min(6, Math.max(1, line.match(/^#{1,6}/)[0].length)) + ">");
                i++;
                continue;
            }

            // Horizontal rule
            if (/^(\*{3,}|-{3,}|_{3,})\s*$/.test(line)) {
                html.push("<hr>");
                i++;
                continue;
            }

            // Blockquotes
            if (/^&gt;\s?/.test(line) || /^\>\s?/.test(line)) {
                var quoteLines = [];
                while (i < lines.length && (/^&gt;\s?/.test(lines[i]) || /^\>\s?/.test(lines[i]))) {
                    quoteLines.push(lines[i].replace(/^&gt;\s?/, "").replace(/^\>\s?/, ""));
                    i++;
                }
                var quoteContent = parseMarkdown(quoteLines.join("\n"));
                html.push("<blockquote>" + quoteContent + "</blockquote>");
                continue;
            }

            // Tables
            if (line.includes("|") && i + 1 < lines.length && /^\s*[\|:\- ]+\s*$/.test(lines[i + 1])) {
                var tableLines = [];
                while (i < lines.length && lines[i].includes("|")) {
                    tableLines.push(lines[i]);
                    i++;
                }

                // first line is table header, second line is separator
                if (tableLines.length >= 2) {
                    var headers = tableLines[0].split("|").slice(1, -1).map(function (h) { return h.trim(); });
                    var cells = tableLines[1].split("|").slice(1, -1);
                    if (cells.every(function (c) { return /^[\s\-:]+$/.test(c); })) {
                        var ths = [];
                        for (var h = 0; h < headers.length; h++) {
                            ths.push("<th>" + parseInlineText(headers[h]) + "</th>");
                        }
                        var rows = [];
                        for (var r = 2; r < tableLines.length; r++) {
                            var vals = tableLines[r].split("|").slice(1, -1);
                            var tr = "<tr>";
                            for (var c = 0; c < Math.max(ths.length, vals.length); c++) {
                                tr += "<td>" + (vals[c] ? parseInlineText(vals[c].trim()) : "") + "</td>";
                            }
                            tr += "</tr>";
                            rows.push(tr);
                        }
                        var tableHtml = '<table><thead><tr>' + ths.join("") + "</tr></thead><tbody>" + rows.join("") + "</tbody></table>";
                        html.push(tableHtml);
                        continue;
                    }
                }
            }

            // Unordered / ordered lists
            if (/^\s*[-+*]\s/.test(line) || /^\s*\d+\.\s/.test(line)) {
                var listResult = parseList(lines, i);
                html.push(listResult.html);
                i = listResult.newIndex;
                continue;
            }

            // Paragraphs: collect consecutive non-blank lines that are not special block-level elements
            var paraLines = [];
            while (i < lines.length && lines[i].trim()) {
                var curLine = lines[i];
                if (/^#{1,6}\s+/.test(curLine) || /^```/.test(curLine) || /^(\*{3,}|-{3,}|_{3,})\s*$/.test(curLine)) break;
                if (/^&gt;\s?/.test(curLine) || /^\>\s?/.test(curLine)) break;
                if (/^\s*[-+*]\s/.test(curLine) || /^\s*\d+\.\s/.test(curLine)) break;
                if (curLine.includes("|") && i + 1 < lines.length && /^\s*[\|:\- ]+\s*$/.test(lines[i + 1])) break;
                paraLines.push(curLine);
                i++;
            }
            if (paraLines.length > 0) {
                html.push("<p>" + parseInlineText(paraLines.join(" ")) + "</p>");
            }
        }

        return html.join("\n");
    }

    window.parseMarkdown = parseMarkdown;
})();
