// Read the Word main story in document order. Never load external references or objects.
const scriptFileLimit = 80 * 1024 * 1024;
const xmlLimit = 24 * 1024 * 1024;
async function readScriptFile(file) {
  if (file.size > scriptFileLimit) throw Error('文件过大。请先在 Word 中另存一份去掉图片的台本。');
  if (/\.docx$/i.test(file.name)) return wordParagraphs(await readWordXML(file));
  if (/\.txt$/i.test(file.name)) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    try {
      const encoding = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' : 'utf-8';
      return new TextDecoder(encoding, {fatal:true}).decode(bytes);
    } catch {
      return new TextDecoder('gb18030').decode(bytes);
    }
  }
  if (/\.doc$/i.test(file.name)) throw Error('这是旧版 .doc 文件。请在 Word 里另存为 .docx 后再导入。');
  throw Error('请选择 Word 文档（.docx）或纯文本（.txt）。场记存档用“打开场记”读取。');
}

async function readWordXML(file) {
  let part;
  try {
    const zip = await JSZip.loadAsync(file);
    part = zip.file('word/document.xml');
  } catch {
    throw Error('无法打开这份 Word 文档。请检查文件是否损坏、加密，或仍是 .doc 格式。');
  }
  if (!part) throw Error('没有找到 Word 正文。请用 Word 另存为 .docx 文件。');
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    const stream = part.internalStream('uint8array');
    stream.on('data', data => {
      size += data.length;
      if (size > xmlLimit) {
        stream.pause();
        reject(Error('正文过大，建议按幕拆分 Word 文档再导入。'));
      } else chunks.push(data);
    });
    stream.on('error', () => reject(Error('读取 Word 正文失败，请重新另存一份文档。')));
    stream.on('end', () => resolve(new Blob(chunks).text()));
    stream.resume();
  });
}

function wordParagraphs(xml) {
  if (/<!DOCTYPE/i.test(xml)) throw Error('不支持这份文档的 XML 格式。');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const bodyNode = doc.getElementsByTagNameNS('*', 'body')[0];
  if (!bodyNode || doc.getElementsByTagName('parsererror').length) throw Error('Word 正文结构不完整。');
  const rows = [];
  const children = (node, tag) => Array.from(node.children).filter(c => c.localName === tag);
  const ignored = new Set(['del','delText','moveFrom','pPr','rPr','instrText','fldSimplePr','drawing','pict','object','proofErr']);
  function readRun(node) {
    let text = '';
    for (const c of node.children) {
      const tag = c.localName;
      if (ignored.has(tag)) continue;
      if (tag === 't') text += c.textContent;
      else if (tag === 'tab') text += '\t';
      else if (tag === 'br' || tag === 'cr') text += '\n';
      else if (tag === 'noBreakHyphen') text += '-';
      else text += readRun(c);
    }
    return text;
  }
  function readTable(node) {
    let header = null;
    for (const tr of children(node, 'tr')) {
      const cells = children(tr,'tc').map(cell => children(cell,'p').map(readRun).join('\n').trim());
      const compact = cells.map(t => t.replace(/[\s：:]/g, ''));
      const index = re => compact.findIndex(t => re.test(t));
      const role = index(/^(说话人|说话者|人物|人物名|角色|角色名|角色名称|姓名|发言人|台词人|人物名称)$/);
      const prop = index(/^(道具|道具名|道具名称|物件|物品名称)$/);
      const quantity = index(/^(数量|件数|个数)$/);
      const words = index(/^(台词|台词内容|对话|台词及动作|对白|内容|台本|正文|台词及舞台提示)$/);
      const action = index(/^(动作|舞台指示|舞台提示|舞台动作|走位|舞台说明|舞台调度)$/);
      const scene = index(/^(场次|幕场|场景)$/);
      if (words >= 0 || (role >= 0 || prop >= 0) && cells.length > 1 && compact.some(t => /^(?:编号|序号|演员|扮演者|演员姓名|演员名|备注|介绍|人物介绍|小传|数量|说明|性别|年龄|特征|动作|舞台指示|人物关系)$/.test(t))) {
        header = {role,prop,quantity,words,action,scene,prevScene:''};
        continue;
      }
      const values = cells.filter(Boolean);
      if (!values.length) continue;
      if (header) {
        const who = cells[header.role] || '';
        const speech = cells[header.words] || '';
        const movement = cells[header.action] || '';
        const thing = cells[header.prop] || '';
        const title = cells[header.scene];
        if (title && title !== header.prevScene) {
          header.prevScene = title;
          rows.push(/^第.+[幕场]/.test(title) ? title : '场次：' + title);
        }
        if (header.words === -1 && header.action === -1 && who) rows.push('人物：'+who);
        if (movement) rows.push('［'+movement.replace(/\n/g, ' ')+'］');
        if (speech) {
          if (/^(舞台指示|舞台提示|动作|场景|舞台说明|提示|说明)$/.test(who)) rows.push('［'+speech.replace(/\n/g,' ')+'］');
          else if (who) rows.push(who.replace(/[:：]$/, '')+'：'+speech.replace(/\n(?![^：:\n]{1,10}[：:])/g,' '));
          else rows.push(speech);
        } else if (header.words !== -1 && values.length === 1 && !movement && !thing && !title) rows.push(values[0]);
        if (thing) {
          const count=(cells[header.quantity]||'').normalize('NFKC');
          const suffix=/^\d+$/.test(count)?'×'+count:/^[一二三四五六七八九十两\d]+[件把张个台本条盏杯只套支封副]$/.test(count)?count:'';
          rows.push('道具：'+thing.replace(/\n/g,'、')+suffix);
        }
      } else {
        if (/^\d+[.、]?$/.test(values[0]) && values.length>2) values.shift();
        rows.push(values.join('\t'));
      }
    }
  }
  function walk(node) {
    for (const c of node.children) {
      if (ignored.has(c.localName)) continue;
      if (c.localName === 'p') rows.push(readRun(c));
      else if (c.localName === 'tbl') readTable(c);
      else if (['sdt','sdtContent','ins','moveTo','customXml'].includes(c.localName)) walk(c);
    }
  }
  walk(bodyNode);
  return rows.join('\n');
}
