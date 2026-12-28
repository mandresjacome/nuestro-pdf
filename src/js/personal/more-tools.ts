import type { Action, FileKind, Group } from './actions';

type Row = [
  tool: string,
  icon: string,
  es: string,
  en: string,
  options?: {
    es?: string;
    en?: string;
    /** Recibe varios archivos a la vez. */
    many?: boolean;
    /** Trabaja con dos archivos. */
    pair?: boolean;
    /** No recibe el archivo abierto: empieza de cero o pide otro formato. */
    alone?: boolean;
  },
];

const COLORS: Record<Group, Action['color']> = {
  edit: 'yellow',
  organize: 'green',
  improve: 'blue',
  export: 'purple',
  create: 'red',
};

const many = true;
const pair = true;
const alone = true;

/** Las demás herramientas de BentoPDF, de la más usada a la más técnica. */
const ROWS: Record<Group, Row[]> = {
  edit: [
    ['add-stamps', 'ph-stamp', 'Agregar sellos', 'Add stamps'],
    ['add-watermark', 'ph-drop', 'Marca de agua', 'Watermark'],
    [
      'page-numbers',
      'ph-list-numbers',
      'Numerar páginas',
      'Number the pages',
      {
        es: 'Pone el número en cada página',
        en: 'Puts a number on every page',
      },
    ],
    [
      'header-footer',
      'ph-paragraph',
      'Encabezado y pie de página',
      'Header and footer',
    ],
    [
      'crop-pdf',
      'ph-crop',
      'Recortar márgenes',
      'Crop margins',
      { es: 'Quita los bordes de las páginas', en: 'Trims the page edges' },
    ],
    [
      'remove-annotations',
      'ph-eraser',
      'Quitar comentarios',
      'Remove comments',
      {
        es: 'Borra comentarios, resaltados y enlaces',
        en: 'Clears comments, highlights and links',
      },
    ],
    [
      'form-creator',
      'ph-file-plus',
      'Crear formulario',
      'Create a form',
      { es: 'Agrega campos para rellenar', en: 'Add fields to fill in' },
    ],
    [
      'digital-sign-pdf',
      'ph-certificate',
      'Firma digital con certificado',
      'Digital signature',
      {
        es: 'Necesita un certificado .pfx, .p12 o .pem',
        en: 'Needs a .pfx, .p12 or .pem certificate',
      },
    ],
    [
      'validate-signature-pdf',
      'ph-seal-check',
      'Validar firma digital',
      'Validate a signature',
    ],
    [
      'timestamp-pdf',
      'ph-clock',
      'Sello de fecha y hora',
      'Timestamp',
      {
        es: 'Certifica por internet que el documento ya existía',
        en: 'Certifies online that the document existed',
      },
    ],
    ['bookmark', 'ph-bookmark', 'Editar marcadores', 'Edit bookmarks'],
    [
      'table-of-contents',
      'ph-list',
      'Crear índice',
      'Table of contents',
      { es: 'A partir de los marcadores', en: 'Built from the bookmarks' },
    ],
    ['text-color', 'ph-eyedropper', 'Color del texto', 'Text color'],
    ['background-color', 'ph-palette', 'Color de fondo', 'Background color'],
    [
      'adjust-colors',
      'ph-sliders-horizontal',
      'Ajustar brillo y color',
      'Adjust colors',
    ],
    [
      'pdf-to-greyscale',
      'ph-circle-half-tilt',
      'Pasar a blanco y negro',
      'Black and white',
    ],
    ['invert-colors', 'ph-circle-half', 'Invertir colores', 'Invert colors'],
    ['scanner-effect', 'ph-scan', 'Efecto escaneado', 'Scanner effect'],
    [
      'bates-numbering',
      'ph-hash',
      'Numeración Bates',
      'Bates numbering',
      {
        many,
        es: 'Numeración seguida entre varios documentos legales',
        en: 'Running numbers across legal documents',
      },
    ],
    [
      'add-page-labels',
      'ph-text-aa',
      'Etiquetas de página',
      'Page labels',
      { es: 'Números romanos o prefijos', en: 'Roman numerals or prefixes' },
    ],
    ['pdf-layers', 'ph-stack-simple', 'Capas del PDF', 'PDF layers'],
  ],
  organize: [
    [
      'pdf-multi-tool',
      'ph-pencil-ruler',
      'Todo en uno',
      'All in one',
      {
        many,
        es: 'Une, divide, gira y ordena en una sola pantalla',
        en: 'Merge, split, rotate and sort on one screen',
      },
    ],
    [
      'extract-pages',
      'ph-export',
      'Extraer páginas',
      'Extract pages',
      { es: 'Las guarda en archivos aparte', en: 'Saves them as new files' },
    ],
    ['delete-pages', 'ph-trash', 'Eliminar páginas', 'Delete pages'],
    ['rotate-pdf', 'ph-arrow-clockwise', 'Girar páginas', 'Rotate pages'],
    [
      'add-blank-page',
      'ph-file-plus',
      'Agregar página en blanco',
      'Add a blank page',
    ],
    [
      'remove-blank-pages',
      'ph-file-minus',
      'Quitar páginas en blanco',
      'Remove blank pages',
    ],
    [
      'compare-pdfs',
      'ph-git-diff',
      'Comparar dos PDF',
      'Compare two PDFs',
      { pair },
    ],
    [
      'n-up-pdf',
      'ph-grid-four',
      'Varias páginas por hoja',
      'Several pages per sheet',
    ],
    [
      'pdf-booklet',
      'ph-book-open',
      'Folleto para imprimir',
      'Printable booklet',
    ],
    [
      'reverse-pages',
      'ph-sort-descending',
      'Invertir el orden',
      'Reverse the order',
      { many },
    ],
    [
      'divide-pages',
      'ph-columns',
      'Partir páginas por la mitad',
      'Cut pages in half',
    ],
    [
      'rotate-custom',
      'ph-arrows-clockwise',
      'Girar a otro ángulo',
      'Rotate to any angle',
    ],
    [
      'combine-single-page',
      'ph-arrows-out-line-vertical',
      'Unir en una sola página',
      'Join into one page',
    ],
    [
      'posterize-pdf',
      'ph-notepad',
      'Dividir en varias hojas',
      'Split into a poster',
      {
        es: 'Una página grande en varias pequeñas, tipo afiche',
        en: 'One large page across several sheets',
      },
    ],
    [
      'alternate-merge',
      'ph-shuffle',
      'Intercalar documentos',
      'Interleave documents',
      {
        many,
        es: 'Una página de cada PDF, por turnos',
        en: 'One page from each PDF in turn',
      },
    ],
    [
      'duplex-collate',
      'ph-arrows-vertical',
      'Ordenar escaneo a doble cara',
      'Sort a two-sided scan',
    ],
    [
      'overlay-pdf',
      'ph-stack',
      'Superponer dos PDF',
      'Overlay two PDFs',
      { pair },
    ],
    ['add-attachments', 'ph-paperclip', 'Agregar adjuntos', 'Add attachments'],
    [
      'edit-attachments',
      'ph-paperclip-horizontal',
      'Ver o quitar adjuntos',
      'View or remove attachments',
    ],
    [
      'extract-attachments',
      'ph-download',
      'Sacar adjuntos',
      'Extract attachments',
      { many },
    ],
    [
      'pdf-to-zip',
      'ph-file-zip',
      'Guardar en un ZIP',
      'Save as a ZIP',
      { many },
    ],
    [
      'pdf-workflow',
      'ph-tree-structure',
      'Flujos de trabajo',
      'Workflows',
      {
        alone,
        es: 'Encadena varias herramientas',
        en: 'Chains several tools together',
      },
    ],
  ],
  improve: [
    [
      'unlock-pdf',
      'ph-lock-open',
      'Quitar contraseña',
      'Remove the password',
      { many },
    ],
    [
      'remove-restrictions',
      'ph-link-break',
      'Quitar restricciones',
      'Remove restrictions',
      {
        es: 'Permite imprimir, copiar y editar',
        en: 'Allows printing, copying and editing',
      },
    ],
    [
      'change-permissions',
      'ph-shield-check',
      'Cambiar permisos',
      'Change permissions',
    ],
    [
      'repair-pdf',
      'ph-wrench',
      'Reparar PDF',
      'Repair PDF',
      { many, es: 'Recupera archivos dañados', en: 'Recovers damaged files' },
    ],
    [
      'deskew-pdf',
      'ph-perspective',
      'Enderezar escaneo',
      'Straighten a scan',
      { many },
    ],
    [
      'flatten-pdf',
      'ph-stack',
      'Aplanar PDF',
      'Flatten PDF',
      {
        many,
        es: 'Deja fijos los campos y comentarios',
        en: 'Locks fields and comments in place',
      },
    ],
    [
      'fix-page-size',
      'ph-ruler',
      'Igualar tamaño de páginas',
      'Same page size',
    ],
    [
      'page-dimensions',
      'ph-ruler',
      'Ver medidas de las páginas',
      'Page dimensions',
    ],
    ['view-metadata', 'ph-info', 'Ver propiedades', 'View properties'],
    [
      'edit-metadata',
      'ph-note-pencil',
      'Editar propiedades',
      'Edit properties',
      { es: 'Autor, título y otros datos', en: 'Author, title and more' },
    ],
    ['remove-metadata', 'ph-file-x', 'Borrar propiedades', 'Remove properties'],
    [
      'sanitize-pdf',
      'ph-broom',
      'Limpiar datos ocultos',
      'Clean hidden data',
      {
        es: 'Quita propiedades, comentarios y scripts',
        en: 'Removes properties, comments and scripts',
      },
    ],
    [
      'pdf-to-pdfa',
      'ph-archive',
      'Convertir a PDF/A',
      'Convert to PDF/A',
      { many, es: 'Formato para archivar', en: 'Long-term archiving format' },
    ],
    [
      'rasterize-pdf',
      'ph-image',
      'Convertir páginas en imagen',
      'Turn pages into images',
      {
        many,
        es: 'Sigue siendo PDF, sin texto para copiar',
        en: 'Still a PDF, without selectable text',
      },
    ],
    [
      'linearize-pdf',
      'ph-gauge',
      'Optimizar para la web',
      'Optimize for the web',
      { many },
    ],
    [
      'font-to-outline',
      'ph-text-outdent',
      'Convertir letras en trazos',
      'Fonts to outlines',
      { many },
    ],
  ],
  export: [
    ['pdf-to-jpg', 'ph-file-jpg', 'Exportar a JPG', 'Export to JPG'],
    ['pdf-to-png', 'ph-file-png', 'Exportar a PNG', 'Export to PNG'],
    [
      'pdf-to-text',
      'ph-text-aa',
      'Exportar a texto',
      'Export to text',
      { many },
    ],
    [
      'extract-images',
      'ph-download-simple',
      'Sacar las imágenes',
      'Extract images',
      { many },
    ],
    ['extract-tables', 'ph-table', 'Sacar las tablas', 'Extract tables'],
    ['pdf-to-csv', 'ph-file-csv', 'Exportar a CSV', 'Export to CSV'],
    ['pdf-to-svg', 'ph-file-svg', 'Exportar a SVG', 'Export to SVG', { many }],
    ['pdf-to-webp', 'ph-file-image', 'Exportar a WebP', 'Export to WebP'],
    ['pdf-to-tiff', 'ph-file-image', 'Exportar a TIFF', 'Export to TIFF'],
    ['pdf-to-bmp', 'ph-file-image', 'Exportar a BMP', 'Export to BMP'],
    [
      'pdf-to-markdown',
      'ph-markdown-logo',
      'Exportar a Markdown',
      'Export to Markdown',
      { many },
    ],
    [
      'pdf-to-json',
      'ph-file-code',
      'Exportar a JSON',
      'Export to JSON',
      { many },
    ],
    [
      'pdf-to-cbz',
      'ph-book-open',
      'Exportar a CBZ',
      'Export to CBZ',
      { es: 'Para lectores de cómics', en: 'For comic readers' },
    ],
    [
      'prepare-pdf-for-ai',
      'ph-sparkle',
      'Preparar para IA',
      'Prepare for AI',
      { many },
    ],
  ],
  create: [
    ['txt-to-pdf', 'ph-text-t', 'Texto a PDF', 'Text to PDF', { alone }],
    ['email-to-pdf', 'ph-envelope', 'Correo a PDF', 'Email to PDF', { alone }],
    [
      'pages-to-pdf',
      'ph-file-text',
      'Pages a PDF',
      'Pages to PDF',
      { alone, es: 'Documentos de Mac', en: 'Mac documents' },
    ],
    [
      'epub-to-pdf',
      'ph-book-open-text',
      'EPUB a PDF',
      'EPUB to PDF',
      { alone, es: 'Libros electrónicos', en: 'E-books' },
    ],
    [
      'mobi-to-pdf',
      'ph-book-open-text',
      'MOBI a PDF',
      'MOBI to PDF',
      { alone, es: 'Libros electrónicos', en: 'E-books' },
    ],
    [
      'fb2-to-pdf',
      'ph-book-bookmark',
      'FB2 a PDF',
      'FB2 to PDF',
      { alone, es: 'Libros electrónicos', en: 'E-books' },
    ],
    [
      'cbz-to-pdf',
      'ph-book-open',
      'CBZ a PDF',
      'CBZ to PDF',
      { alone, es: 'Cómics', en: 'Comics' },
    ],
    [
      'pub-to-pdf',
      'ph-book-open',
      'Publisher a PDF',
      'Publisher to PDF',
      { alone },
    ],
    ['vsd-to-pdf', 'ph-git-branch', 'Visio a PDF', 'Visio to PDF', { alone }],
    [
      'odg-to-pdf',
      'ph-image',
      'ODG a PDF',
      'ODG to PDF',
      { alone, es: 'Dibujos de LibreOffice', en: 'LibreOffice drawings' },
    ],
    [
      'markdown-to-pdf',
      'ph-markdown-logo',
      'Markdown a PDF',
      'Markdown to PDF',
      { alone },
    ],
    ['xps-to-pdf', 'ph-scan', 'XPS a PDF', 'XPS to PDF', { alone }],
    ['wps-to-pdf', 'ph-file-text', 'WPS a PDF', 'WPS to PDF', { alone }],
    [
      'wpd-to-pdf',
      'ph-file-text',
      'WordPerfect a PDF',
      'WordPerfect to PDF',
      { alone },
    ],
    ['xml-to-pdf', 'ph-file-code', 'XML a PDF', 'XML to PDF', { alone }],
    ['json-to-pdf', 'ph-file-code', 'JSON a PDF', 'JSON to PDF', { alone }],
  ],
};

/** Repetidas: el mismo formato ya lo recibe la herramienta de la derecha. */
export const COVERED: Record<string, string> = {
  'jpg-to-pdf': 'image-to-pdf',
  'png-to-pdf': 'image-to-pdf',
  'webp-to-pdf': 'image-to-pdf',
  'svg-to-pdf': 'image-to-pdf',
  'bmp-to-pdf': 'image-to-pdf',
  'heic-to-pdf': 'image-to-pdf',
  'tiff-to-pdf': 'image-to-pdf',
  'psd-to-pdf': 'image-to-pdf',
  'odt-to-pdf': 'word-to-pdf',
  'rtf-to-pdf': 'word-to-pdf',
  'ods-to-pdf': 'excel-to-pdf',
  'csv-to-pdf': 'excel-to-pdf',
  'odp-to-pdf': 'powerpoint-to-pdf',
};

const pdf: FileKind[] = ['pdf'];

export const MORE: Action[] = (Object.keys(ROWS) as Group[]).flatMap((group) =>
  ROWS[group].map(([tool, icon, es, en, options = {}]) => ({
    tool,
    group,
    icon,
    color: COLORS[group],
    accepts: options.alone ? [] : pdf,
    many: options.many,
    pair: options.pair,
    extra: true,
    es: [es, options.es ?? ''],
    en: [en, options.en ?? ''],
  }))
);
