/**
 * Utility to parse custom color tags and formatting into clean HTML
 * Supported tags:
 * [red]text[/red] -> red bold
 * [blue]text[/blue] -> blue bold
 * [green]text[/green] -> green bold
 * [orange]text[/orange] -> orange bold
 * [purple]text[/purple] -> purple bold
 * [color=#hex or name]text[/color] -> custom color
 * [b]text[/b] -> bold
 * [u]text[/u] -> underline
 * [i]text[/i] -> italic
 */

export const parseColorTagsToHtml = (text, options = {}) => {
  if (!text) return '';

  let processed = text;

  // Replace sample template tags if requested
  if (options.previewVariables) {
    processed = processed
      .replace(/{month}/g, 'November 2026')
      .replace(/{invoice_number}/g, '301P, 301S, 301M')
      .replace(/{customer_name}/g, 'Acme Corporation');
  }

  // Convert custom color shortcodes
  processed = processed
    .replace(/\[red\](.*?)\[\/red\]/gis, '<span style="color: #dc2626; font-weight: bold;">$1</span>')
    .replace(/\[blue\](.*?)\[\/blue\]/gis, '<span style="color: #2563eb; font-weight: bold;">$1</span>')
    .replace(/\[green\](.*?)\[\/green\]/gis, '<span style="color: #16a34a; font-weight: bold;">$1</span>')
    .replace(/\[orange\](.*?)\[\/orange\]/gis, '<span style="color: #ea580c; font-weight: bold;">$1</span>')
    .replace(/\[purple\](.*?)\[\/purple\]/gis, '<span style="color: #9333ea; font-weight: bold;">$1</span>')
    .replace(/\[color=([^\]]+)\](.*?)\[\/color\]/gis, '<span style="color: $1;">$2</span>')
    .replace(/\[b\](.*?)\[\/b\]/gis, '<strong style="font-weight: bold;">$1</strong>')
    .replace(/\[u\](.*?)\[\/u\]/gis, '<span style="text-decoration: underline;">$1</span>')
    .replace(/\[i\](.*?)\[\/i\]/gis, '<em style="font-style: italic;">$1</em>');

  // Split into paragraphs
  const paragraphs = processed.split(/\r?\n\s*\r?\n/);
  return paragraphs
    .map((para) => {
      const cleanPara = para.trim().replace(/\r?\n/g, '<br/>');
      if (!cleanPara) return '';
      return `<p style="margin: 12px 0; line-height: 1.6; color: #1e293b; font-size: 13.5px;">${cleanPara}</p>`;
    })
    .filter(Boolean)
    .join('');
};

/**
 * Helper to wrap selected text in a textarea with a tag
 */
export const insertTagInTextarea = (textarea, value, setValue, openTag, closeTag, defaultPlaceholder = 'Text') => {
  if (!textarea) return;

  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const selectedText = value.substring(start, end) || defaultPlaceholder;

  const replacement = `${openTag}${selectedText}${closeTag}`;
  const newValue = value.substring(0, start) + replacement + value.substring(end);

  setValue(newValue);

  // Restore focus and selection
  setTimeout(() => {
    textarea.focus();
    textarea.setSelectionRange(start + openTag.length, start + openTag.length + selectedText.length);
  }, 10);
};
