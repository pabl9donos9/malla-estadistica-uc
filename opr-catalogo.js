// =============================================================================
// CATÁLOGO DE OPTATIVOS DE PROFUNDIZACIÓN (OPR) — ESTADÍSTICA UC
// =============================================================================
//
// ¿CÓMO ACTUALIZAR LA OFERTA DE OPR CADA SEMESTRE? (Toma ~2 minutos)
//
// 1) (Opcional) Cambia el texto de OPR_SEMESTRE_OFERTA más abajo para indicar
//    el semestre que se está publicando (ej. '2° Semestre 2026').
//    Si lo dejas vacío (''), la página mostrará simplemente "Próximo semestre".
//
// 2) En la lista OPR_DEFINICION, revisa cada curso y cambia:
//      confirmadoProximoSemestre: true   -> Si SE DICTA el próximo semestre
//      confirmadoProximoSemestre: false  -> Si NO está confirmado (histórico)
//
// 3) Si quieres AGREGAR un OPR nuevo, copia un bloque completo desde { hasta },
//    pégalo al final de la lista (respetando la coma entre bloques) y completa:
//      - sigla:                     Sigla oficial del curso (ej. 'EYP3029')
//      - nombre:                    Nombre visible del ramo
//      - creditos:                  Créditos UC (número, normalmente 10)
//      - prerrequisitos:            Lista de siglas entre corchetes, ej. ['EYP2307']
//                                   o [] si no tiene prerrequisitos
//      - confirmadoProximoSemestre: true o false (sin comillas)
//      - nota:                      Texto aclaratorio opcional, o '' si no aplica
//
// Consejos rápidos para no cometer errores de formato:
//   • Conserva las comillas simples '...' en los textos.
//   • No borres las comas al final de cada propiedad ni entre cursos.
//   • No modifiques el código debajo de "NO EDITAR DEBAJO DE ESTA LÍNEA".
// =============================================================================

window.MallaApp = window.MallaApp || {};

(function (app) {
    // Etiqueta opcional del periodo de oferta actual (ej. '2° Semestre 2026' o '')
    const OPR_SEMESTRE_OFERTA = '';

    // Lista editable de Optativos de Profundización (OPR)
    const OPR_DEFINICION = [
        {
            sigla: 'EYP3029',
            nombre: 'Intro. a la Investigación de Mercado',
            creditos: 10,
            prerrequisitos: ['EYP2307'],
            confirmadoProximoSemestre: false,
            nota: ''
        },
        {
            sigla: 'EYP2097',
            nombre: 'Taller de Iniciación Científica',
            creditos: 10,
            prerrequisitos: ['EYP2307'],
            confirmadoProximoSemestre: false,
            nota: ''
        },
        {
            sigla: 'EYP2425',
            nombre: 'ANOVA y Diseño de Experimentos',
            creditos: 10,
            prerrequisitos: ['EYP2307'],
            confirmadoProximoSemestre: false,
            nota: ''
        },
        {
            sigla: 'EYP2427',
            nombre: 'Minería de Datos e Intel. de Negocios',
            creditos: 10,
            prerrequisitos: ['EYP2307'],
            confirmadoProximoSemestre: false,
            nota: ''
        },
        {
            sigla: 'EYP2435',
            nombre: 'Análisis Multivariado',
            creditos: 10,
            prerrequisitos: ['EYP2307'],
            confirmadoProximoSemestre: false,
            nota: 'En el buscacursos aparece EYP2305, pero probablemente es el símil'
        },
        {
            sigla: 'EYP2437',
            nombre: 'Estadística para Gestión de Riesgo de Crédito',
            creditos: 10,
            prerrequisitos: [],
            confirmadoProximoSemestre: false,
            nota: 'Desconocido el Pre-requisito'
        },
        {
            sigla: 'EYP2605',
            nombre: 'Intro. a la Matemática de Seguros',
            creditos: 10,
            prerrequisitos: ['EYP1027'],
            confirmadoProximoSemestre: false,
            nota: ''
        },
        {
            sigla: 'EYP2627',
            nombre: 'Mod. Estadísticos para Portafolios de Inversión',
            creditos: 10,
            prerrequisitos: ['EYP2127'],
            confirmadoProximoSemestre: false,
            nota: ''
        },
        {
            sigla: 'EYP3039',
            nombre: 'Transferencia Tecnológica de la Ciencia de Datos',
            creditos: 10,
            prerrequisitos: [],
            confirmadoProximoSemestre: false,
            nota: 'Desconocido el Pre-requisito'
        },
        {
            sigla: 'EYP3417',
            nombre: 'Estadística Espacial',
            creditos: 10,
            prerrequisitos: ['EYP2807'],
            confirmadoProximoSemestre: false,
            nota: ''
        },
        {
            sigla: 'EPG3422',
            nombre: 'Análisis de Sobrevivencia',
            creditos: 10,
            prerrequisitos: [],
            confirmadoProximoSemestre: false,
            nota: 'Desconocido el Pre-requisito'
        },
        {
            sigla: 'EYP3447',
            nombre: 'Psicometría',
            creditos: 10,
            prerrequisitos: ['EYP3307'],
            confirmadoProximoSemestre: false,
            nota: ''
        },
        {
            sigla: 'EYP3507',
            nombre: 'Bioestadística',
            creditos: 10,
            prerrequisitos: ['EYP2307'],
            confirmadoProximoSemestre: false,
            nota: ''
        },
        {
            sigla: 'IIC2233',
            nombre: 'Programación Avanzada',
            creditos: 10,
            prerrequisitos: ['IIC1103'],
            confirmadoProximoSemestre: false,
            nota: ''
        },
        {
            sigla: 'IIC2413',
            nombre: 'Bases de Datos',
            creditos: 10,
            prerrequisitos: [],
            confirmadoProximoSemestre: false,
            nota: 'Los Pre-requisitos: (IIC1253 y IIC2233) o ICS2122 o IRB2002 o IDI2025 o IBM2123. No hay ninguno en malla'
        },
        {
            sigla: 'IIC2440',
            nombre: 'Procesamiento Datos Masivos',
            creditos: 10,
            prerrequisitos: [],
            confirmadoProximoSemestre: false,
            nota: 'Los Pre-requisitos:(IIC2412 o IIC2413) y (IIC2132 o IIC2133). No hay ninguno en malla'
        },
        {
            sigla: 'IIC2613',
            nombre: 'Inteligencia Artificial',
            creditos: 10,
            prerrequisitos: ['EYP1027', 'IIC2233'],
            confirmadoProximoSemestre: false,
            nota: 'En el buscacursos aparece EYP1025, pero probablemente es el símil'
        },
        {
            sigla: 'EYP3207',
            nombre: 'Métodos Bayesianos II',
            creditos: 10,
            prerrequisitos: ['EYP2807'],
            confirmadoProximoSemestre: false,
            nota: 'No se pudo verificar buscacursos'
        },
        {
            sigla: 'EYP3322',
            nombre: 'Intro. al Análisis de Sobrevivencia',
            creditos: 10,
            prerrequisitos: ['EYP2307'],
            confirmadoProximoSemestre: false,
            nota: ''
        },
        {
            sigla: 'EYP3540',
            nombre: 'Análisis Estadístico con Datos Faltantes',
            creditos: 10,
            prerrequisitos: [],
            confirmadoProximoSemestre: false,
            nota: 'Desconocido el Pre-requisito'
        }
    ];

    // =========================================================================
    // NO EDITAR DEBAJO DE ESTA LÍNEA
    // Normalización defensiva para evitar que un error menor rompa la página.
    // =========================================================================

    function normalizarPrerrequisitos(valor) {
        let lista = [];
        if (Array.isArray(valor)) {
            lista = valor;
        } else if (typeof valor === 'string' && valor.trim() !== '') {
            lista = valor.split(',');
        }

        const vistos = new Set();
        const limpios = [];
        lista.forEach(item => {
            if (typeof item !== 'string') return;
            const sigla = item.trim().toUpperCase();
            if (!sigla || vistos.has(sigla)) return;
            vistos.add(sigla);
            limpios.push(sigla);
        });
        return Object.freeze(limpios);
    }

    function normalizarEntradaOPR(item, indice) {
        if (!item || typeof item !== 'object') {
            console.warn(`OPR ignorado en posición ${indice + 1}: entrada inválida.`);
            return null;
        }

        const siglaBruta = typeof item.sigla === 'string' ? item.sigla : item.id;
        const sigla = typeof siglaBruta === 'string' ? siglaBruta.trim().toUpperCase() : '';
        if (!sigla) {
            console.warn(`OPR ignorado en posición ${indice + 1}: falta la sigla.`);
            return null;
        }

        const nombre = typeof item.nombre === 'string' && item.nombre.trim() !== ''
            ? item.nombre.trim()
            : sigla;

        const credBruto = item.creditos !== undefined ? item.creditos : item.cred;
        const creditosNum = Number(credBruto);
        const creditos = Number.isFinite(creditosNum) && creditosNum >= 0 ? creditosNum : 10;

        const preBruto = item.prerrequisitos !== undefined ? item.prerrequisitos : item.pre;
        const prerrequisitos = normalizarPrerrequisitos(preBruto);

        const confirmadoProximoSemestre = item.confirmadoProximoSemestre === true;
        const nota = typeof item.nota === 'string' ? item.nota.trim() : '';

        return Object.freeze({
            // Campos principales en español
            sigla,
            nombre,
            creditos,
            prerrequisitos,
            confirmadoProximoSemestre,
            nota,
            // Alias de compatibilidad interna
            id: sigla,
            cred: creditos,
            pre: prerrequisitos
        });
    }

    const siglasVistas = new Set();
    const catalogoNormalizado = [];

    (Array.isArray(OPR_DEFINICION) ? OPR_DEFINICION : []).forEach((item, idx) => {
        const normalizado = normalizarEntradaOPR(item, idx);
        if (!normalizado) return;
        if (siglasVistas.has(normalizado.sigla)) {
            console.warn(`OPR duplicado en datos/opr-catalogo.js: "${normalizado.sigla}". Se mantendrá la primera aparición.`);
            return;
        }
        siglasVistas.add(normalizado.sigla);
        catalogoNormalizado.push(normalizado);
    });

    const OPR_CATALOGO = Object.freeze(catalogoNormalizado);

    const OPR_CATALOGO_POR_ID = Object.freeze(
        OPR_CATALOGO.reduce((acc, opr) => {
            acc[opr.sigla] = opr;
            return acc;
        }, {})
    );

    const semestreOfertaLimpio = typeof OPR_SEMESTRE_OFERTA === 'string'
        ? OPR_SEMESTRE_OFERTA.trim()
        : '';

    app.OPR_SEMESTRE_OFERTA = semestreOfertaLimpio;
    app.OPR_CATALOGO = OPR_CATALOGO;
    app.OPR_CATALOGO_POR_ID = OPR_CATALOGO_POR_ID;
    app.obtenerOPRCatalogo = function (oprId) {
        if (typeof oprId !== 'string') return null;
        const clave = oprId.trim().toUpperCase();
        return OPR_CATALOGO_POR_ID[clave] || null;
    };
})(window.MallaApp);
