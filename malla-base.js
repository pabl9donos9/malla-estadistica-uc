// Catálogo oficial e inmutable de ramos de la carrera de Estadística (malla base).
// Contiene únicamente la ficha fija de cada curso/espacio oficial (sin progreso del estudiante).
window.MallaApp = window.MallaApp || {};

(function (app) {
    const MALLA_BASE_DEFINICION = [
        // Semestre 1 (Otoño)
        { id: 'MAT1107', nombre: 'Introducción al Cálculo', cred: 10, sem_orig: 1, pre: [], co: [], anual: false, periodoAnual: null },
        { id: 'MAT1207', nombre: 'Intro. al Álgebra y Geometría', cred: 10, sem_orig: 1, pre: [], co: [], anual: false, periodoAnual: null },
        { id: 'EYP1707', nombre: 'Intro. al Manejo y Exp. de Datos', cred: 15, sem_orig: 1, pre: [], co: [], anual: true, periodoAnual: 'otono' },
        { id: 'MAT0007', nombre: 'Taller de Matemáticas', cred: 15, sem_orig: 1, pre: [], co: [], anual: true, periodoAnual: 'otono' },
        { id: 'VRA100C', nombre: 'Test Com. Escrita', cred: 0, sem_orig: 1, pre: [], co: [], anual: false, periodoAnual: null },
        { id: 'VRA2000', nombre: 'Test de Inglés', cred: 0, sem_orig: 1, pre: [], co: [], anual: false, periodoAnual: null },
        { id: 'VRA4000', nombre: 'Integridad Académica', cred: 0, sem_orig: 1, pre: [], co: [], anual: false, periodoAnual: null },

        // Semestre 2 (Primavera)
        { id: 'MAT1610', nombre: 'Cálculo I', cred: 10, sem_orig: 2, pre: ['MAT1107'], co: [], anual: false, periodoAnual: null },
        { id: 'MAT1203', nombre: 'Álgebra Lineal', cred: 10, sem_orig: 2, pre: ['MAT1207'], co: [], anual: false, periodoAnual: null },
        { id: 'EYP1016', nombre: 'Introducción a la Estadística', cred: 15, sem_orig: 2, pre: ['MAT1107'], co: ['MAT1610'], anual: false, periodoAnual: null },
        { id: 'FIL2001', nombre: 'Filosofía: ¿Para qué?', cred: 10, sem_orig: 2, pre: [], co: [], anual: false, periodoAnual: null },

        // Semestre 3 (Otoño)
        { id: 'MAT1620', nombre: 'Cálculo II', cred: 10, sem_orig: 3, pre: ['MAT1610'], co: [], anual: false, periodoAnual: null },
        { id: 'IIC1103', nombre: 'Intro. a la Programación', cred: 10, sem_orig: 3, pre: [], co: [], anual: false, periodoAnual: null },
        { id: 'EAE105A', nombre: 'Introducción a la Economía', cred: 10, sem_orig: 3, pre: [], co: [], anual: false, periodoAnual: null },
        { id: 'OFG1', nombre: 'Formación General', cred: 10, sem_orig: 3, pre: [], co: [], anual: false, periodoAnual: null },
        { id: 'OFG2', nombre: 'Formación General', cred: 10, sem_orig: 3, pre: [], co: [], anual: false, periodoAnual: null },

        // Semestre 4 (Primavera)
        { id: 'EYP1027', nombre: 'Modelos Probabilísticos', cred: 15, sem_orig: 4, pre: ['MAT1620', 'EYP1016'], co: ['MAT2107'], anual: false, periodoAnual: null },
        { id: 'MAT2107', nombre: 'Métodos Matemáticos para Est.', cred: 10, sem_orig: 4, pre: ['MAT1620', 'MAT1203'], co: [], anual: false, periodoAnual: null },
        { id: 'EAA210E', nombre: 'Fund. de Gestión Financiera', cred: 10, sem_orig: 4, pre: [], co: [], anual: false, periodoAnual: null },
        { id: 'TEO', nombre: 'Formación Teológica', cred: 10, sem_orig: 4, pre: [], co: [], anual: false, periodoAnual: null },
        { id: 'OFG3', nombre: 'Formación General', cred: 10, sem_orig: 4, pre: [], co: [], anual: false, periodoAnual: null },

        // Semestre 5 (Otoño)
        { id: 'EYP2127', nombre: 'Inferencia Estadística', cred: 15, sem_orig: 5, pre: ['EYP1027'], co: [], anual: false, periodoAnual: null },
        { id: 'EYP2017', nombre: 'Procesos Estocásticos', cred: 15, sem_orig: 5, pre: ['EYP1027'], co: [], anual: false, periodoAnual: null },
        { id: 'MAT2605', nombre: 'Cálculo Científico I', cred: 10, sem_orig: 5, pre: ['MAT2107'], co: [], anual: false, periodoAnual: null },
        { id: 'OFG4', nombre: 'Formación General', cred: 10, sem_orig: 5, pre: [], co: [], anual: false, periodoAnual: null },

        // Semestre 6 (Primavera)
        { id: 'EYP2307', nombre: 'Análisis de Regresión', cred: 15, sem_orig: 6, pre: ['EYP2127'], co: [], anual: false, periodoAnual: null },
        { id: 'EYP2117', nombre: 'Simulación Estocástica', cred: 15, sem_orig: 6, pre: ['EYP1027'], co: [], anual: true, periodoAnual: 'primavera', nota: 'Pre-requisitos: EYP1027 o EYP2017' },
        { id: 'LET0010', nombre: 'Habilidades Comunicativas', cred: 10, sem_orig: 6, pre: [], co: ['EYP2307'], anual: true, periodoAnual: 'primavera' },
        { id: 'OFG5', nombre: 'Formación General', cred: 10, sem_orig: 6, pre: [], co: [], anual: false, periodoAnual: null },

        // Semestre 7 (Otoño)
        { id: 'EYP2807', nombre: 'Métodos Bayesianos', cred: 15, sem_orig: 7, pre: ['EYP2127'], co: [], anual: true, periodoAnual: 'otono' },
        { id: 'EYP2717', nombre: 'Software Estadístico', cred: 5, sem_orig: 7, pre: ['EYP2307'], co: [], anual: true, periodoAnual: 'otono' },
        { id: 'OPT1', nombre: 'OPR (Sin definir)', cred: 10, sem_orig: 7, pre: [], co: [], anual: false, periodoAnual: null, isOPRSlot: true },
        { id: 'OPT2', nombre: 'OPR (Sin definir)', cred: 10, sem_orig: 7, pre: [], co: [], anual: false, periodoAnual: null, isOPRSlot: true },
        { id: 'OFG6', nombre: 'Formación General', cred: 10, sem_orig: 7, pre: [], co: [], anual: false, periodoAnual: null },

        // Semestre 8 (Primavera)
        { id: 'EYP2707', nombre: 'Intro. Comp. Estadística', cred: 15, sem_orig: 8, pre: ['EYP2807', 'MAT2605', 'EYP2307'], co: [], anual: true, periodoAnual: 'primavera' },
        { id: 'EYP2417', nombre: 'Muestreo', cred: 10, sem_orig: 8, pre: ['EYP2307'], co: [], anual: true, periodoAnual: 'primavera' },
        { id: 'EYP2007', nombre: 'Desarrollo de Carrera', cred: 5, sem_orig: 8, pre: ['EYP2307'], co: [], anual: true, periodoAnual: 'primavera' },
        { id: 'OPT3', nombre: 'OPR (Sin definir)', cred: 10, sem_orig: 8, pre: [], co: [], anual: false, periodoAnual: null, isOPRSlot: true },
        { id: 'OPT4', nombre: 'OPR (Sin definir)', cred: 10, sem_orig: 8, pre: [], co: [], anual: false, periodoAnual: null, isOPRSlot: true },

        // Semestre 9 (Otoño)
        { id: 'EYP3707', nombre: 'M.E. Grandes Vol. Datos', cred: 10, sem_orig: 9, pre: ['EYP2707'], co: [], anual: true, periodoAnual: 'otono' },
        { id: 'EYP3307', nombre: 'Modelos Lineales Generalizados', cred: 10, sem_orig: 9, pre: ['EYP2307'], co: [], anual: true, periodoAnual: 'otono' },
        { id: 'EYP3007', nombre: 'Consultoría Estadística', cred: 10, sem_orig: 9, pre: ['EYP2007'], co: [], anual: true, periodoAnual: 'otono' },
        { id: 'ETI8016', nombre: 'Ética para Ciencia de Datos', cred: 10, sem_orig: 9, pre: [], co: [], anual: false, periodoAnual: null },
        { id: 'OPT5', nombre: 'OPR (Sin definir)', cred: 10, sem_orig: 9, pre: [], co: [], anual: false, periodoAnual: null, isOPRSlot: true },

        // Semestre 10 (Primavera)
        { id: 'EYP3407', nombre: 'Tópicos Aplicados', cred: 10, sem_orig: 10, pre: ['EYP2807'], co: [], anual: true, periodoAnual: 'primavera' },
        { id: 'EYP3907', nombre: 'Series de Tiempo', cred: 10, sem_orig: 10, pre: ['EYP2307'], co: [], anual: true, periodoAnual: 'primavera' },
        { id: 'EYP3097', nombre: 'Práctica Profesional', cred: 20, sem_orig: 10, pre: ['EYP3007', 'EYP2007'], co: [], anual: false, periodoAnual: null },
        { id: 'OPT6', nombre: 'OPR (Sin definir)', cred: 10, sem_orig: 10, pre: [], co: [], anual: false, periodoAnual: null, isOPRSlot: true }
    ];

    const MALLA_BASE = Object.freeze(
        MALLA_BASE_DEFINICION.map(curso => Object.freeze({
            ...curso,
            pre: Object.freeze([...curso.pre]),
            co: Object.freeze([...curso.co]),
            isOPRSlot: Boolean(curso.isOPRSlot)
        }))
    );

    const MALLA_CATALOGO_POR_ID = Object.freeze(
        MALLA_BASE.reduce((acc, curso) => {
            acc[curso.id] = curso;
            return acc;
        }, {})
    );

    app.MALLA_BASE = MALLA_BASE;
    app.MALLA_CATALOGO_POR_ID = MALLA_CATALOGO_POR_ID;
    app.obtenerCursoCatalogo = function (cursoBaseId) {
        return MALLA_CATALOGO_POR_ID[cursoBaseId] || null;
    };
})(window.MallaApp);
