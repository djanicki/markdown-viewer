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
        // Escape source text before adding any markup so raw HTML in a Markdown
        // document is always displayed as text.
        text = escapeHtml(text);

        // Images ![alt](src)
        text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, function (_, alt, src) {
            var safeSrc = safeUrl(src, true);
            return safeSrc === null ? "" : '<img src="' + safeSrc + '" alt="' + alt + '">';
        });
        // Links [text](url "optional title")
        text = text.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+(?:&quot;([\s\S]*?)&quot;|'([^']*)'|\(([^)]*)\)))?\)/g, function (_, label, href, doubleQuotedTitle, singleQuotedTitle, parenthesizedTitle) {
            const safeHref = safeUrl(href, false);
            if (safeHref === null) return label;

            const title = doubleQuotedTitle ?? singleQuotedTitle ?? parenthesizedTitle;
            const tooltip = title ? title + " — " + safeHref : safeHref;
            return '<a href="' + safeHref + '" title="' + tooltip + '" rel="noopener noreferrer">' + label + '</a>';
        });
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

    function safeUrl(value, isImage) {
        var url = value.trim();
        var normalized = url.replace(/[\u0000-\u0020\u007f]/g, "");

        // Disallow protocol-relative URLs and every explicit scheme except
        // ordinary web/mail links. Images remain local to avoid remote fetches.
        if (normalized.startsWith("//")) return null;
        var scheme = /^([a-z][a-z0-9+.-]*):/i.exec(normalized);
        if (scheme) {
            var allowed = isImage ? [] : ["http", "https", "mailto"];
            if (!allowed.includes(scheme[1].toLowerCase())) return null;
        }

        return url;
    }

    function headingSlug(text, usedSlugs) {
        let slug = text
            .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
            .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
            .replace(/[`*_~]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff -]/g, "")
            .trim()
            .replace(/[\s-]+/g, "-");

        if (!slug) slug = "section";
        let candidate = slug;
        let suffix = 1;
        while (usedSlugs[candidate]) {
            candidate = slug + "-" + suffix++;
        }
        usedSlugs[candidate] = true;
        return candidate;
    }

    function parseList(lines, startIndex) {
        var marker = /^(\s*)([-+*]|\d+\.)\s+(.*)$/.exec(lines[startIndex] || "");
        if (!marker) return { html: "", newIndex: startIndex };
        var indent = marker[1].length;
        var tag = /^\d/.test(marker[2]) ? "ol" : "ul";
        var items = [];
        var i = startIndex;
        while (i < lines.length) {
            var current = /^(\s*)([-+*]|\d+\.)\s+(.*)$/.exec(lines[i]);
            if (!current || current[1].length < indent) break;
            if (current[1].length > indent) {
                var nested = parseList(lines, i);
                if (!items.length || !nested.html) break;
                items[items.length - 1] = items[items.length - 1].replace(/<\/li>$/, nested.html + "</li>");
                i = nested.newIndex;
                continue;
            }
            if ((/^\d/.test(current[2]) ? "ol" : "ul") !== tag) break;
            items.push("<li>" + parseInline(current[3]));
            i++;
            while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s{2,}(?:[-+*]|\d+\.)\s+/.test(lines[i])) {
                items[items.length - 1] += " " + parseInline(lines[i].trim());
                i++;
            }
            items[items.length - 1] += "</li>";
        }
        return { html: "<" + tag + ">" + items.join("") + "</" + tag + ">", newIndex: i };
    }

    function splitTableRow(row) {
        row = row.trim().replace(/^\|/, "").replace(/\|$/, "");
        return row.split(/(?<!\\)\|/).map(function (cell) { return cell.replace(/\\\|/g, "|").trim(); });
    }

    function parseMarkdown(src, usedHeadingSlugs) {
        usedHeadingSlugs = usedHeadingSlugs || Object.create(null);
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
                var text = line.replace(/^#{1,6}\s+/, "").replace(/\s+#+\s*$/, "");
                var headingLevel = line.match(/^#{1,6}/)[0].length;
                const headingId = headingSlug(text, usedHeadingSlugs);
                html.push('<h' + headingLevel + ' id="' + headingId + '">' + parseInline(text) + "</h" + headingLevel + ">");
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
                var quoteContent = parseMarkdown(quoteLines.join("\n"), usedHeadingSlugs);
                html.push("<blockquote>" + quoteContent + "</blockquote>");
                continue;
            }

            // Tables
            if (line.includes("|") && i + 1 < lines.length && /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1])) {
                var tableLines = [];
                while (i < lines.length && lines[i].includes("|")) {
                    tableLines.push(lines[i]);
                    i++;
                }

                // first line is table header, second line is separator
                if (tableLines.length >= 2) {
                    var headers = splitTableRow(tableLines[0]);
                    var cells = splitTableRow(tableLines[1]);
                    if (cells.length === headers.length && cells.every(function (c) { return /^:?-+:?$/.test(c); })) {
                        var ths = [];
                        for (var h = 0; h < headers.length; h++) {
                            ths.push("<th>" + parseInline(headers[h]) + "</th>");
                        }
                        var rows = [];
                        for (var r = 2; r < tableLines.length; r++) {
                            var vals = splitTableRow(tableLines[r]);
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
                html.push("<p>" + parseInline(paraLines.join(" ")) + "</p>");
            }
        }

        return html.join("\n");
    }

    window.parseMarkdown = parseMarkdown;
})();
