// A small writer for draw.io files: boxes, edges and UML sequence diagrams.

const STYLE = {
  app: 'fillColor=#d5e8d4;strokeColor=#82b366;',
  js: 'fillColor=#dae8fc;strokeColor=#6c8ebf;',
  native: 'fillColor=#e1d5e7;strokeColor=#9673a6;',
  system: 'fillColor=#f5f5f5;strokeColor=#666666;',
  state: 'fillColor=#dae8fc;strokeColor=#6c8ebf;',
  end: 'fillColor=#f8cecc;strokeColor=#b85450;',
};
const TEXT = 'whiteSpace=wrap;html=1;fontSize=12;fontColor=#1a1a1a;';

const escape = (text) =>
  String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/** Labels are HTML for draw.io: escaped once as text, and once more as an attribute. */
const label = (text) => escape(escape(text).replaceAll('\n', '<br>'));

export class Page {
  #cells = [];
  #nextId = 2;

  constructor(id, name, width, height) {
    Object.assign(this, { id, name, width, height });
    // draw.io exports the bounding box: this keeps a margin, and white in dark themes.
    this.box('', 0, 0, width, height, 'rounded=0;fillColor=#ffffff;strokeColor=none;');
    this.box(name, 24, 16, width - 48, 34, 'fillColor=none;strokeColor=none;align=left;fontSize=20;fontStyle=1;');
  }

  #add(value, attributes, geometry) {
    const id = `c${this.#nextId++}`;
    this.#cells.push(
      `<mxCell id="${id}" value="${label(value)}" parent="1" ${attributes}>${geometry}</mxCell>`,
    );
    return id;
  }

  box(text, x, y, width, height, style) {
    return this.#add(
      text,
      `style="${TEXT}${style}" vertex="1"`,
      `<mxGeometry x="${x}" y="${y}" width="${width}" height="${height}" as="geometry"/>`,
    );
  }

  node(text, kind, x, y, width, height, extra = '') {
    return this.box(text, x, y, width, height, `rounded=1;arcSize=12;${STYLE[kind]}${extra}`);
  }

  frame(text, x, y, width, height) {
    return this.box(
      text,
      x,
      y,
      width,
      height,
      'rounded=1;arcSize=3;fillColor=none;strokeColor=#999999;dashed=1;verticalAlign=top;align=left;spacingLeft=10;spacingTop=4;fontStyle=1;',
    );
  }

  note(text, x, y, width, height) {
    return this.box(
      text,
      x,
      y,
      width,
      height,
      'shape=note;size=12;fillColor=#fff2cc;strokeColor=#d6b656;align=left;spacingLeft=8;spacingRight=8;fontSize=11;',
    );
  }

  /** An edge between two nodes. `exit` and `entry` are [x, y] from 0 to 1 on their borders. */
  edge(text, from, to, { exit, entry, points = [], style = '' } = {}) {
    const anchor = (name, at) => (at ? `${name}X=${at[0]};${name}Y=${at[1]};${name}Dx=0;${name}Dy=0;` : '');
    const path = points.map(([x, y]) => `<mxPoint x="${x}" y="${y}"/>`).join('');
    return this.#add(
      text,
      `style="endArrow=block;endFill=1;html=1;rounded=1;edgeStyle=orthogonalEdgeStyle;fontSize=11;fontColor=#1a1a1a;strokeColor=#444444;labelBackgroundColor=#ffffff;${anchor('exit', exit)}${anchor('entry', entry)}${style}" edge="1" source="${from}" target="${to}"`,
      `<mxGeometry relative="1" as="geometry">${path ? `<Array as="points">${path}</Array>` : ''}</mxGeometry>`,
    );
  }

  /** A horizontal message between two points of a sequence diagram. */
  message(text, x1, x2, y, isReply) {
    const style = isReply ? 'endArrow=open;dashed=1;' : 'endArrow=block;endFill=1;';
    const points =
      x1 === x2
        ? `<mxPoint x="${x1}" y="${y}" as="sourcePoint"/><mxPoint x="${x1}" y="${y + 20}" as="targetPoint"/><Array as="points"><mxPoint x="${x1 + 34}" y="${y}"/><mxPoint x="${x1 + 34}" y="${y + 20}"/></Array>`
        : `<mxPoint x="${x1}" y="${y}" as="sourcePoint"/><mxPoint x="${x2}" y="${y}" as="targetPoint"/>`;
    const align = x1 === x2 ? 'align=left;verticalAlign=middle;spacingLeft=22;' : 'verticalAlign=bottom;';
    return this.#add(
      text,
      `style="html=1;rounded=0;fontSize=11;fontColor=#1a1a1a;strokeColor=#333333;labelBackgroundColor=#ffffff;${style}${align}" edge="1"`,
      `<mxGeometry relative="1" as="geometry">${points}</mxGeometry>`,
    );
  }

  toString() {
    return `<diagram id="${this.id}" name="${escape(this.name)}"><mxGraphModel grid="0" page="1" pageWidth="${this.width}" pageHeight="${this.height}" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${this.#cells.join('')}</root></mxGraphModel></diagram>`;
  }
}

const TOP = 70;
const HEAD = 46;
const ROW = 38;

/**
 * A UML sequence diagram. Steps, from top to bottom:
 *   [from, to, text]           a call
 *   [from, to, text, 'reply']  a dashed reply
 *   { note, over: [a, b] }     a note across these lifelines
 *   { frame, text, steps }     a combined fragment: alt, opt, loop
 *   { otherwise }              inside a frame: the next branch
 */
export function sequence(id, name, { actors, steps, gap = 190 }) {
  const left = 40;
  const x = Object.fromEntries(actors.map(([key], index) => [key, left + gap / 2 + index * gap]));
  const width = left * 2 + gap * actors.length;

  const heightOf = (step) => {
    if (step.frame) return 44 + step.steps.reduce((sum, inner) => sum + heightOf(inner), 0) + 14;
    if (step.otherwise) return 40;
    if (step.note) return step.note.split('\n').length * 15 + 26;
    return step[0] === step[1] ? ROW + 12 : ROW + (step[2].split('\n').length - 1) * 14;
  };
  const total = steps.reduce((sum, step) => sum + heightOf(step), 0);
  const height = TOP + HEAD + 24 + total + 40;
  const page = new Page(id, name, width, height);

  // The frames come first, so that they are drawn behind everything else.
  const guards = [];
  const drawFrames = (list, top, depth) => {
    let y = top;
    for (const step of list) {
      const h = heightOf(step);
      if (step.frame) {
        const inset = 12 + depth * 14;
        page.box(
          step.frame,
          inset,
          y + 6,
          width - inset * 2,
          h - 12,
          'shape=umlFrame;width=52;height=22;pointerEvents=0;fillColor=#eeeeee;strokeColor=#888888;fontStyle=1;fontSize=11;swimlaneFillColor=none;',
        );
        guards.push([step.text, inset + 58, y + 6]);
        drawFrames(step.steps, y + 44, depth + 1);
      } else if (step.otherwise) {
        const inset = 12 + (depth - 1) * 14;
        page.box('', inset, y + 8, width - inset * 2, 1, 'shape=line;strokeColor=#888888;dashed=1;fillColor=none;');
        guards.push([step.otherwise, inset + 8, y + 10]);
      }
      y += h;
    }
  };
  drawFrames(steps, TOP + HEAD + 24, 0);

  for (const [key, text, kind] of actors) {
    page.box(
      text,
      x[key] - 78,
      TOP,
      156,
      height - TOP - 24,
      `shape=umlLifeline;perimeter=lifelinePerimeter;container=0;collapsible=0;recursiveResize=0;outlineConnect=0;size=${HEAD};rounded=1;fontStyle=1;${STYLE[kind]}`,
    );
  }

  const draw = (list, top) => {
    let y = top;
    for (const step of list) {
      const h = heightOf(step);
      if (step.frame) draw(step.steps, y + 44);
      else if (step.note) {
        const ends = step.over.map((key) => x[key]);
        const from = Math.min(...ends) - 84;
        page.note(step.note, from, y + 6, Math.max(...ends) + 84 - from, h - 12);
      } else if (!step.otherwise) {
        const [from, to, text, reply] = step;
        page.message(text, x[from], x[to], from === to ? y + 14 : y + h - 8, reply === 'reply');
      }
      y += h;
    }
  };
  draw(steps, TOP + HEAD + 24);

  // Last, and on white: the lifelines would cross them out.
  for (const [text, left, top] of guards) {
    page.box(`[${text}]`, left, top, width - left - 30, 22, 'fillColor=none;strokeColor=none;align=left;fontSize=11;fontStyle=2;labelBackgroundColor=#ffffff;');
  }
  return page;
}

export function toFile(pages) {
  return `<mxfile host="expo-stt" type="device">${pages.join('')}</mxfile>\n`;
}
