import { MORE } from './more-tools';

export type FileKind = 'pdf' | 'image' | 'word' | 'excel' | 'powerpoint';

export type Group = 'edit' | 'organize' | 'export' | 'create' | 'improve';

/** Categorías del panel, en el orden en que se ven. */
export const GROUPS: { id: Group; es: string; en: string }[] = [
  { id: 'edit', es: 'Editar y firmar', en: 'Edit and sign' },
  { id: 'organize', es: 'Combinar y organizar', en: 'Combine and organize' },
  { id: 'improve', es: 'Optimizar y proteger', en: 'Optimize and protect' },
  { id: 'export', es: 'Exportar un PDF', en: 'Export a PDF' },
  { id: 'create', es: 'Crear un PDF', en: 'Create a PDF' },
];

export interface Action {
  tool: string;
  group: Group;
  icon: string;
  color: 'blue' | 'green' | 'pink' | 'purple' | 'red' | 'yellow';
  es: [title: string, hint: string];
  en: [title: string, hint: string];
  accepts: FileKind[];
  /** Funciona con varios archivos a la vez. */
  many?: boolean;
  /** Funciona con uno o dos archivos. */
  pair?: boolean;
  /** Va después de las principales, en «más herramientas». */
  extra?: boolean;
}

const pdf: FileKind[] = ['pdf'];

/** Lo que más se usa, con los nombres que trae Acrobat en español. */
export const ACTIONS: Action[] = [
  {
    tool: 'edit-pdf-text',
    group: 'edit',
    icon: 'ph-cursor-text',
    color: 'pink',
    accepts: pdf,
    es: ['Editar PDF', 'Corrige el texto directamente'],
    en: ['Edit PDF', 'Fix the text in place'],
  },
  {
    tool: 'edit-pdf',
    group: 'edit',
    icon: 'ph-highlighter',
    color: 'yellow',
    accepts: pdf,
    many: true,
    es: ['Agregar comentarios', 'Lee, resalta, comenta o tapa datos'],
    en: ['Add comments', 'Read, highlight, comment or redact'],
  },
  {
    tool: 'sign-pdf',
    group: 'edit',
    icon: 'ph-pen-nib',
    color: 'purple',
    accepts: pdf,
    es: ['Firmar', 'Dibuja, escribe o sube tu firma'],
    en: ['Sign', 'Draw, type or upload your signature'],
  },
  {
    tool: 'merge-pdf',
    group: 'organize',
    icon: 'ph-browsers',
    color: 'blue',
    accepts: pdf,
    many: true,
    es: ['Combinar archivos', 'Junta varios PDF en uno'],
    en: ['Combine files', 'Join several PDFs into one'],
  },
  {
    tool: 'organize-pdf',
    group: 'organize',
    icon: 'ph-squares-four',
    color: 'green',
    accepts: pdf,
    es: ['Organizar páginas', 'Mueve, repite o borra páginas'],
    en: ['Organize pages', 'Move, duplicate or delete pages'],
  },
  {
    tool: 'compress-pdf',
    group: 'improve',
    icon: 'ph-arrows-in',
    color: 'red',
    accepts: pdf,
    many: true,
    es: ['Comprimir PDF', 'Que pese menos para el correo o WhatsApp'],
    en: ['Compress PDF', 'Smaller, for email or chat'],
  },
  {
    tool: 'pdf-to-word',
    group: 'export',
    icon: 'ph-file-doc',
    color: 'blue',
    accepts: pdf,
    many: true,
    es: ['Exportar a Word', 'Queda en .docx para editar'],
    en: ['Export to Word', 'An editable .docx'],
  },
  {
    tool: 'ocr-pdf',
    group: 'improve',
    icon: 'ph-scan',
    color: 'green',
    accepts: pdf,
    es: ['Escaneo y OCR', 'Convierte un escaneado en texto'],
    en: ['Scan & OCR', 'Turn a scan into text'],
  },
  {
    tool: 'form-filler',
    group: 'edit',
    icon: 'ph-list-checks',
    color: 'purple',
    accepts: pdf,
    es: ['Rellenar formulario', 'Escribe en los campos'],
    en: ['Fill in a form', 'Type into the fields'],
  },
  {
    tool: 'split-pdf',
    group: 'organize',
    icon: 'ph-scissors',
    color: 'green',
    accepts: pdf,
    es: ['Dividir PDF', 'Saca las páginas que necesites'],
    en: ['Split PDF', 'Take out the pages you need'],
  },
  {
    tool: 'pdf-to-excel',
    group: 'export',
    icon: 'ph-file-xls',
    color: 'green',
    accepts: pdf,
    es: ['Exportar a Excel', 'Saca las tablas'],
    en: ['Export to Excel', 'Pull out the tables'],
  },
  {
    tool: 'protect-pdf',
    group: 'improve',
    icon: 'ph-lock-key',
    color: 'blue',
    accepts: pdf,
    es: ['Proteger PDF', 'Ponle una contraseña'],
    en: ['Protect PDF', 'Add a password'],
  },
  {
    tool: 'image-to-pdf',
    group: 'create',
    icon: 'ph-image',
    color: 'red',
    accepts: ['image'],
    many: true,
    es: ['Fotos a PDF', 'Una o varias imágenes'],
    en: ['Photos to PDF', 'One or several images'],
  },
  {
    tool: 'word-to-pdf',
    group: 'create',
    icon: 'ph-microsoft-word-logo',
    color: 'blue',
    accepts: ['word'],
    many: true,
    es: ['Word a PDF', 'Conserva el formato'],
    en: ['Word to PDF', 'Keeps the layout'],
  },
  {
    tool: 'excel-to-pdf',
    group: 'create',
    icon: 'ph-microsoft-excel-logo',
    color: 'green',
    accepts: ['excel'],
    many: true,
    es: ['Excel a PDF', 'Hojas de cálculo'],
    en: ['Excel to PDF', 'Spreadsheets'],
  },
  {
    tool: 'powerpoint-to-pdf',
    group: 'create',
    icon: 'ph-microsoft-powerpoint-logo',
    color: 'red',
    accepts: ['powerpoint'],
    many: true,
    es: ['PowerPoint a PDF', 'Presentaciones'],
    en: ['PowerPoint to PDF', 'Slides'],
  },
];

/** Las principales y todas las demás. */
export const ALL: Action[] = [...ACTIONS, ...MORE];

const EXTENSIONS: Record<string, FileKind> = {
  pdf: 'pdf',
  jpg: 'image',
  jpeg: 'image',
  png: 'image',
  webp: 'image',
  heic: 'image',
  heif: 'image',
  bmp: 'image',
  tif: 'image',
  tiff: 'image',
  svg: 'image',
  doc: 'word',
  docx: 'word',
  odt: 'word',
  rtf: 'word',
  xls: 'excel',
  xlsx: 'excel',
  ods: 'excel',
  csv: 'excel',
  ppt: 'powerpoint',
  pptx: 'powerpoint',
  odp: 'powerpoint',
};

export function kindOf(file: Pick<File, 'name' | 'type'>): FileKind | null {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (EXTENSIONS[extension]) return EXTENSIONS[extension];
  if (file.type === 'application/pdf') return 'pdf';
  return file.type.startsWith('image/') ? 'image' : null;
}

/** Acciones que sirven para esos archivos, en el orden de la portada. */
export function actionsFor(files: File[], from = ACTIONS): Action[] {
  if (files.length === 0) return from;
  const kinds = new Set(files.map(kindOf));
  return from.filter(
    (action) =>
      [...kinds].every(
        (kind) => kind !== null && action.accepts.includes(kind)
      ) &&
      (files.length === 1 || action.many || (action.pair && files.length === 2))
  );
}

export const isSpanish = (): boolean =>
  document.documentElement.lang.startsWith('es');

export const say = (es: string, en: string): string => (isSpanish() ? es : en);

export const labels = (action: Action): [string, string] =>
  isSpanish() ? action.es : action.en;
