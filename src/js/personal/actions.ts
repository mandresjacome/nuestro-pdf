/** Lo que más se usa, con palabras de todos los días. */
export type FileKind = 'pdf' | 'image' | 'word' | 'excel' | 'powerpoint';

export interface Action {
  tool: string;
  icon: string;
  es: [title: string, hint: string];
  en: [title: string, hint: string];
  accepts: FileKind[];
  /** Funciona con varios archivos a la vez. */
  many?: boolean;
}

const pdf: FileKind[] = ['pdf'];

export const ACTIONS: Action[] = [
  {
    tool: 'edit-pdf-text',
    icon: 'ph-cursor-text',
    accepts: pdf,
    es: ['Cambiar texto', 'Corrige palabras dentro del PDF'],
    en: ['Edit text', 'Fix words inside the PDF'],
  },
  {
    tool: 'sign-pdf',
    icon: 'ph-pen-nib',
    accepts: pdf,
    es: ['Firmar', 'Dibuja, escribe o sube tu firma'],
    en: ['Sign', 'Draw, type or upload your signature'],
  },
  {
    tool: 'form-filler',
    icon: 'ph-list-checks',
    accepts: pdf,
    es: ['Llenar formulario', 'Escribe en los campos'],
    en: ['Fill a form', 'Type into the fields'],
  },
  {
    tool: 'edit-pdf',
    icon: 'ph-highlighter',
    accepts: pdf,
    many: true,
    es: ['Leer y anotar', 'Resalta, comenta o tapa datos'],
    en: ['Read and annotate', 'Highlight, comment or redact'],
  },
  {
    tool: 'merge-pdf',
    icon: 'ph-browsers',
    accepts: pdf,
    many: true,
    es: ['Unir varios', 'Junta varios PDF en uno'],
    en: ['Merge', 'Join several PDFs into one'],
  },
  {
    tool: 'split-pdf',
    icon: 'ph-scissors',
    accepts: pdf,
    es: ['Separar', 'Saca las páginas que necesites'],
    en: ['Split', 'Take out the pages you need'],
  },
  {
    tool: 'organize-pdf',
    icon: 'ph-squares-four',
    accepts: pdf,
    es: ['Ordenar páginas', 'Mueve, repite o borra páginas'],
    en: ['Organize pages', 'Move, duplicate or delete pages'],
  },
  {
    tool: 'compress-pdf',
    icon: 'ph-arrows-in',
    accepts: pdf,
    many: true,
    es: ['Bajarle el peso', 'Para correo o WhatsApp'],
    en: ['Make it smaller', 'For email or chat'],
  },
  {
    tool: 'pdf-to-word',
    icon: 'ph-file-doc',
    accepts: pdf,
    many: true,
    es: ['Pasar a Word', 'Queda en .docx para editar'],
    en: ['To Word', 'An editable .docx'],
  },
  {
    tool: 'pdf-to-excel',
    icon: 'ph-file-xls',
    accepts: pdf,
    es: ['Pasar a Excel', 'Saca las tablas'],
    en: ['To Excel', 'Pull out the tables'],
  },
  {
    tool: 'ocr-pdf',
    icon: 'ph-scan',
    accepts: pdf,
    es: ['Leer escaneado', 'Convierte la foto en texto'],
    en: ['Read a scan', 'Turn the picture into text'],
  },
  {
    tool: 'protect-pdf',
    icon: 'ph-lock-key',
    accepts: pdf,
    es: ['Poner clave', 'Protege el archivo'],
    en: ['Add a password', 'Protect the file'],
  },
  {
    tool: 'image-to-pdf',
    icon: 'ph-image',
    accepts: ['image'],
    many: true,
    es: ['Fotos a PDF', 'Una o varias imágenes'],
    en: ['Photos to PDF', 'One or several images'],
  },
  {
    tool: 'word-to-pdf',
    icon: 'ph-microsoft-word-logo',
    accepts: ['word'],
    many: true,
    es: ['Word a PDF', 'Sin perder el formato'],
    en: ['Word to PDF', 'Keeps the layout'],
  },
  {
    tool: 'excel-to-pdf',
    icon: 'ph-microsoft-excel-logo',
    accepts: ['excel'],
    many: true,
    es: ['Excel a PDF', 'Hojas de cálculo'],
    en: ['Excel to PDF', 'Spreadsheets'],
  },
  {
    tool: 'powerpoint-to-pdf',
    icon: 'ph-microsoft-powerpoint-logo',
    accepts: ['powerpoint'],
    many: true,
    es: ['PowerPoint a PDF', 'Presentaciones'],
    en: ['PowerPoint to PDF', 'Slides'],
  },
];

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

export function kindOf(file: File): FileKind | null {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (EXTENSIONS[extension]) return EXTENSIONS[extension];
  if (file.type === 'application/pdf') return 'pdf';
  return file.type.startsWith('image/') ? 'image' : null;
}

/** Acciones que sirven para esos archivos, en el orden de la portada. */
export function actionsFor(files: File[]): Action[] {
  if (files.length === 0) return ACTIONS;
  const kinds = new Set(files.map(kindOf));
  return ACTIONS.filter(
    (action) =>
      [...kinds].every(
        (kind) => kind !== null && action.accepts.includes(kind)
      ) &&
      (files.length === 1 || action.many)
  );
}

export const isSpanish = (): boolean =>
  document.documentElement.lang.startsWith('es');

export const say = (es: string, en: string): string => (isSpanish() ? es : en);

export const labels = (action: Action): [string, string] =>
  isSpanish() ? action.es : action.en;
