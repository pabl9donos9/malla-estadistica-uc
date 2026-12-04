// Gestión de la trayectoria del estudiante, guardado automático (localStorage) y respaldo JSON.
// Mantiene totalmente separado el catálogo oficial (MALLA_BASE / OPR_CATALOGO) del progreso del alumno.
window.MallaApp = window.MallaApp || {};

(function (app) {
    const APP_ID = 'malla-estadistica-uc';
    const SCHEMA_VERSION = 1;
    const STORAGE_KEY = 'malla_estadistica_uc_trayectoria_v1';
    const TIPOS_PERIODO_VALIDOS = ['otono', 'primavera', 'tav'];
    const ESTADOS_INTENTO_VALIDOS = ['pendiente', 'aprobado', 'reprobado', 'retiro_temprano', 'retiro_unico'];
    const MAX_PERIODOS = 40;
    const MAX_INTENTOS = 500;

    function esObjetoPlano(valor) {
        return Boolean(valor) && typeof valor === 'object' && !Array.isArray(valor);
    }

    function parsearNota(valorEntrada) {
        if (valorEntrada === null || valorEntrada === undefined) {
            return { valida: true, vacia: true, nota: null };
        }

        if (typeof valorEntrada === 'number') {
            if (!Number.isFinite(valorEntrada) || valorEntrada < 1.0 || valorEntrada > 7.0) {
                return { valida: false, vacia: false, error: 'Ingresa una nota entre 1,0 y 7,0.' };
            }
            return { valida: true, vacia: false, nota: Math.round(valorEntrada * 10) / 10 };
        }

        if (typeof valorEntrada !== 'string') {
            return { valida: false, vacia: false, error: 'Formato de nota no válido.' };
        }

        const limpio = valorEntrada.trim();
        if (limpio === '') {
            return { valida: true, vacia: true, nota: null };
        }

        const normalizado = limpio.replace(',', '.');
        if (!/^\d+(?:\.\d{1,2})?$/.test(normalizado)) {
            return { valida: false, vacia: false, error: 'Usa un número entre 1,0 y 7,0 (ej. 5,8).' };
        }

        const numero = Number(normalizado);
        if (!Number.isFinite(numero) || numero < 1.0 || numero > 7.0) {
            return { valida: false, vacia: false, error: 'La nota debe estar entre 1,0 y 7,0.' };
        }

        return { valida: true, vacia: false, nota: Math.round(numero * 10) / 10 };
    }

    function crearTrayectoriaInicial() {
        const periodos = [];
        for (let i = 1; i <= 10; i++) {
            periodos.push({
                id: `per-${i}`,
                tipo: i % 2 === 1 ? 'otono' : 'primavera',
                congelado: false
            });
        }

        const intentos = app.MALLA_BASE.map(curso => ({
            uid: `int-${curso.id}-1`,
            cursoBaseId: curso.id,
            oprId: null,
            periodoId: `per-${curso.sem_orig}`,
            estado: 'pendiente',
            nota: null
        }));

        return {
            version: SCHEMA_VERSION,
            app: APP_ID,
            actualizadoEn: null,
            periodos,
            intentos
        };
    }

    function clonarTrayectoria(trayectoria) {
        return {
            version: trayectoria.version,
            app: trayectoria.app,
            actualizadoEn: trayectoria.actualizadoEn || null,
            periodos: trayectoria.periodos.map(p => ({ ...p })),
            intentos: trayectoria.intentos.map(it => ({ ...it }))
        };
    }

    function generarNuevoPeriodoId(periodos) {
        const existentes = new Set(periodos.map(p => p.id));
        let numero = periodos.length + 1;
        while (existentes.has(`per-${numero}`)) {
            numero++;
        }
        return `per-${numero}`;
    }

    function generarNuevoIntentoUid(intentos, cursoBaseId) {
        const existentes = new Set(intentos.map(it => it.uid));
        let numero = 1;
        while (existentes.has(`int-${cursoBaseId}-${numero}`)) {
            numero++;
        }
        return `int-${cursoBaseId}-${numero}`;
    }

    function construirMetadataIntentos(intentos, mapaPeriodos) {
        const grupos = {};
        intentos.forEach((it, idxOrden) => {
            if (!grupos[it.cursoBaseId]) grupos[it.cursoBaseId] = [];
            const periodo = mapaPeriodos[it.periodoId] || null;
            grupos[it.cursoBaseId].push({
                uid: it.uid,
                periodoIndex: periodo ? periodo.index : Number.MAX_SAFE_INTEGER,
                idxOrden
            });
        });

        const metadata = {};
        Object.keys(grupos).forEach(cursoBaseId => {
            const lista = grupos[cursoBaseId].sort((a, b) => {
                if (a.periodoIndex !== b.periodoIndex) {
                    return a.periodoIndex - b.periodoIndex;
                }
                return a.idxOrden - b.idxOrden;
            });

            const total = lista.length;
            lista.forEach((item, pos) => {
                const posterior = lista.find(
                    otro => otro.uid !== item.uid && otro.periodoIndex > item.periodoIndex
                ) || null;
                metadata[item.uid] = {
                    numeroIntento: pos + 1,
                    totalIntentos: total,
                    tieneIntentoPosterior: Boolean(posterior),
                    siguienteIntentoUid: posterior ? posterior.uid : null
                };
            });
        });

        return metadata;
    }

    function determinarSiguienteTipoRegular(periodos) {
        for (let i = periodos.length - 1; i >= 0; i--) {
            if (periodos[i].tipo === 'otono') return 'primavera';
            if (periodos[i].tipo === 'primavera') return 'otono';
        }
        return 'otono';
    }

    function enriquecerPeriodos(periodos) {
        const totalTav = periodos.filter(p => p.tipo === 'tav').length;
        let contadorRegular = 0;
        let contadorTav = 0;

        return periodos.map((p, index) => {
            let numeroRegular = null;
            let numeroTav = null;
            let titulo = '';
            let etiquetaTipo = '';
            let etiquetaCorta = '';

            if (p.tipo === 'tav') {
                contadorTav++;
                numeroTav = contadorTav;
                titulo = totalTav > 1 ? `TAV ${contadorTav}` : 'TAV';
                etiquetaTipo = 'TAV (Verano)';
                etiquetaCorta = 'Verano';
            } else {
                contadorRegular++;
                numeroRegular = contadorRegular;
                titulo = `Semestre ${contadorRegular}`;
                etiquetaTipo = p.tipo === 'otono' ? '1° Semestre (Otoño)' : '2° Semestre (Primavera)';
                etiquetaCorta = p.tipo === 'otono' ? '1° Sem · Otoño' : '2° Sem · Primavera';
            }

            let etiquetaCompleta;
            if (p.congelado) {
                etiquetaCompleta = `${titulo} — Congelado (${etiquetaCorta})`;
            } else if (p.tipo === 'tav') {
                etiquetaCompleta = `${titulo} (Verano)`;
            } else {
                etiquetaCompleta = `${titulo} (${etiquetaCorta})`;
            }

            return {
                ...p,
                index,
                numero: index + 1,
                numeroRegular,
                numeroTav,
                totalTav,
                titulo,
                etiquetaTipo,
                etiquetaCorta,
                etiquetaCompleta
            };
        });
    }

    function validarTrayectoria(datos) {
        const errores = [];

        if (!esObjetoPlano(datos)) {
            return {
                valida: false,
                errores: ['El contenido del archivo no es un objeto de respaldo válido.']
            };
        }

        if (datos.app !== undefined && datos.app !== APP_ID) {
            errores.push('El archivo no corresponde a un respaldo de la Malla de Estadística UC.');
        }

        if (typeof datos.version !== 'number' || !Number.isInteger(datos.version)) {
            errores.push('Falta la versión del formato de respaldo o no es válida.');
        } else if (datos.version > SCHEMA_VERSION) {
            errores.push(`El respaldo pertenece a una versión más nueva (v${datos.version}) que no es compatible con esta versión.`);
        } else if (datos.version < 1) {
            errores.push('La versión del respaldo no es soportada.');
        }

        // Validar periodos
        const periodosLimpios = [];
        const periodoIds = new Set();

        if (!Array.isArray(datos.periodos) || datos.periodos.length === 0) {
            errores.push('La lista de periodos está vacía o dañada.');
        } else if (datos.periodos.length > MAX_PERIODOS) {
            errores.push(`El archivo contiene demasiados periodos (máximo permitido: ${MAX_PERIODOS}).`);
        } else {
            datos.periodos.forEach((p, idx) => {
                if (errores.length >= 8) return;
                if (!esObjetoPlano(p)) {
                    errores.push(`El periodo en la posición ${idx + 1} está dañado.`);
                    return;
                }
                if (typeof p.id !== 'string' || p.id.trim() === '') {
                    errores.push(`El periodo en la posición ${idx + 1} no tiene un identificador válido.`);
                    return;
                }
                const pid = p.id.trim();
                if (periodoIds.has(pid)) {
                    errores.push(`El identificador de periodo "${pid}" está duplicado.`);
                    return;
                }
                if (!TIPOS_PERIODO_VALIDOS.includes(p.tipo)) {
                    errores.push(`El periodo "${pid}" tiene un tipo inválido ("${p.tipo}").`);
                    return;
                }
                if (typeof p.congelado !== 'boolean') {
                    errores.push(`El periodo "${pid}" tiene un valor inválido para "congelado".`);
                    return;
                }

                periodoIds.add(pid);
                periodosLimpios.push({
                    id: pid,
                    tipo: p.tipo,
                    congelado: p.congelado
                });
            });
        }

        // Validar intentos
        const intentosLimpios = [];
        const uids = new Set();
        const cursosBasePresentes = new Set();
        let retirosUnicos = 0;
        let cantidadOprElegidos = 0;
        let cantidadNotas = 0;

        if (!Array.isArray(datos.intentos) || datos.intentos.length === 0) {
            errores.push('La lista de ramos (intentos) está vacía o dañada.');
        } else if (datos.intentos.length > MAX_INTENTOS) {
            errores.push(`El archivo contiene demasiados registros de ramos (máximo permitido: ${MAX_INTENTOS}).`);
        } else {
            datos.intentos.forEach((it, idx) => {
                if (errores.length >= 8) return;
                if (!esObjetoPlano(it)) {
                    errores.push(`El registro de ramo en la posición ${idx + 1} está dañado.`);
                    return;
                }

                if (typeof it.uid !== 'string' || it.uid.trim() === '') {
                    errores.push(`El registro en la posición ${idx + 1} no tiene un identificador único (uid) válido.`);
                    return;
                }
                const uid = it.uid.trim();
                if (uids.has(uid)) {
                    errores.push(`Identificador de intento duplicado: "${uid}".`);
                    return;
                }

                if (typeof it.cursoBaseId !== 'string' || !app.obtenerCursoCatalogo(it.cursoBaseId)) {
                    errores.push(`El curso base "${it.cursoBaseId}" no existe en el catálogo oficial de la malla.`);
                    return;
                }
                const cursoCatalogo = app.obtenerCursoCatalogo(it.cursoBaseId);

                if (typeof it.periodoId !== 'string' || !periodoIds.has(it.periodoId)) {
                    errores.push(`El ramo "${it.cursoBaseId}" apunta a un periodo inexistente ("${it.periodoId}").`);
                    return;
                }

                let oprIdLimpio = null;
                if (it.oprId !== null && it.oprId !== undefined) {
                    if (!cursoCatalogo.isOPRSlot) {
                        errores.push(`El ramo "${it.cursoBaseId}" no es un espacio de OPR, pero tiene un OPR asignado.`);
                        return;
                    }
                    const oprCatalogo = typeof it.oprId === 'string' ? app.obtenerOPRCatalogo(it.oprId) : null;
                    if (!oprCatalogo) {
                        errores.push(`El respaldo contiene un OPR desconocido ("${it.oprId}") en ${it.cursoBaseId}.`);
                        return;
                    }
                    oprIdLimpio = oprCatalogo.sigla;
                    cantidadOprElegidos++;
                }

                if (!ESTADOS_INTENTO_VALIDOS.includes(it.estado)) {
                    errores.push(`El ramo "${it.cursoBaseId}" tiene un estado académico inválido ("${it.estado}").`);
                    return;
                }
                if (it.estado === 'retiro_unico') {
                    retirosUnicos++;
                }

                let notaLimpia = null;
                if (it.nota !== null && it.nota !== undefined) {
                    if (typeof it.nota !== 'number' || !Number.isFinite(it.nota) || it.nota < 1.0 || it.nota > 7.0) {
                        errores.push(`El ramo "${it.cursoBaseId}" tiene una nota fuera de rango (debe estar entre 1.0 y 7.0).`);
                        return;
                    }
                    if (it.estado !== 'retiro_temprano' && it.estado !== 'retiro_unico') {
                        notaLimpia = Math.round(it.nota * 10) / 10;
                        cantidadNotas++;
                    }
                }

                uids.add(uid);
                cursosBasePresentes.add(it.cursoBaseId);
                intentosLimpios.push({
                    uid,
                    cursoBaseId: it.cursoBaseId,
                    oprId: oprIdLimpio,
                    periodoId: it.periodoId,
                    estado: it.estado,
                    nota: notaLimpia
                });
            });
        }

        if (retirosUnicos > 1 && errores.length < 8) {
            errores.push('El respaldo contiene más de un Retiro Único (solo se permite 1 en toda la carrera).');
        }

        // Verificar que no falte ningún ramo obligatorio del catálogo oficial
        if (errores.length === 0) {
            const faltantes = app.MALLA_BASE
                .filter(c => !cursosBasePresentes.has(c.id))
                .map(c => c.id);

            if (faltantes.length > 0) {
                const muestra = faltantes.slice(0, 5).join(', ');
                const extra = faltantes.length > 5 ? ` y ${faltantes.length - 5} más` : '';
                errores.push(`El respaldo está incompleto: faltan ramos obligatorios de la malla (${muestra}${extra}).`);
            }
        }

        if (errores.length > 0) {
            return { valida: false, errores };
        }

        const trayectoriaNormalizada = {
            version: SCHEMA_VERSION,
            app: APP_ID,
            actualizadoEn: typeof datos.actualizadoEn === 'string' ? datos.actualizadoEn : new Date().toISOString(),
            periodos: periodosLimpios,
            intentos: intentosLimpios
        };

        return {
            valida: true,
            trayectoria: trayectoriaNormalizada,
            resumen: {
                cantidadPeriodos: periodosLimpios.length,
                cantidadIntentos: intentosLimpios.length,
                cantidadOprElegidos,
                cantidadNotas,
                actualizadoEn: trayectoriaNormalizada.actualizadoEn,
                exportadoEn: typeof datos.exportadoEn === 'string' ? datos.exportadoEn : null
            }
        };
    }

    function validarRespaldoJSON(textoJSON) {
        if (typeof textoJSON !== 'string' || textoJSON.trim() === '') {
            return {
                valida: false,
                errores: ['El archivo está vacío.']
            };
        }

        let datos;
        try {
            datos = JSON.parse(textoJSON);
        } catch (err) {
            return {
                valida: false,
                errores: ['El archivo no tiene un formato JSON válido o está dañado.']
            };
        }

        return validarTrayectoria(datos);
    }

    const estado = {
        STORAGE_KEY,
        SCHEMA_VERSION,
        APP_ID,
        MAX_PERIODOS,
        MAX_INTENTOS,
        ESTADOS_INTENTO_VALIDOS,

        trayectoria: crearTrayectoriaInicial(),
        draggingUid: null,
        currentOptToEditUid: null,
        showArrows: false,
        ultimoGuardadoEn: null,
        errorAlmacenamiento: false,
        listenersGuardado: [],

        suscribirGuardado(callback) {
            if (typeof callback === 'function') {
                this.listenersGuardado.push(callback);
            }
        },

        notificarGuardado(tipo, detalle) {
            const payload = {
                tipo,
                detalle: detalle || null,
                actualizadoEn: this.ultimoGuardadoEn,
                errorAlmacenamiento: this.errorAlmacenamiento
            };
            this.listenersGuardado.forEach(fn => fn(payload));
        },

        guardarEnStorage(tipoEvento) {
            this.trayectoria.actualizadoEn = new Date().toISOString();
            try {
                window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.trayectoria));
                this.ultimoGuardadoEn = this.trayectoria.actualizadoEn;
                this.errorAlmacenamiento = false;
                this.notificarGuardado(tipoEvento || 'guardado');
                return true;
            } catch (err) {
                console.warn('No se pudo guardar en localStorage:', err);
                this.errorAlmacenamiento = true;
                this.notificarGuardado('error-storage');
                return false;
            }
        },

        borrarStorage() {
            try {
                window.localStorage.removeItem(STORAGE_KEY);
                this.errorAlmacenamiento = false;
            } catch (err) {
                console.warn('No se pudo borrar localStorage:', err);
            }
            this.ultimoGuardadoEn = null;
        },

        cargarDesdeStorage() {
            let raw = null;
            try {
                raw = window.localStorage.getItem(STORAGE_KEY);
            } catch (err) {
                console.warn('No se pudo leer localStorage:', err);
                this.errorAlmacenamiento = true;
                this.trayectoria = crearTrayectoriaInicial();
                return { cargado: false, motivo: 'no-disponible' };
            }

            if (!raw) {
                this.trayectoria = crearTrayectoriaInicial();
                this.ultimoGuardadoEn = null;
                return { cargado: false, motivo: 'vacio' };
            }

            const resultado = validarRespaldoJSON(raw);
            if (!resultado.valida) {
                console.warn('Los datos guardados en localStorage están dañados; se restaurará la malla inicial.', resultado.errores);
                this.trayectoria = crearTrayectoriaInicial();
                this.ultimoGuardadoEn = null;
                return { cargado: false, motivo: 'corrupto', errores: resultado.errores };
            }

            this.trayectoria = clonarTrayectoria(resultado.trayectoria);
            this.ultimoGuardadoEn = this.trayectoria.actualizadoEn;
            this.errorAlmacenamiento = false;
            return { cargado: true, resumen: resultado.resumen };
        },

        obtenerPeriodos() {
            return enriquecerPeriodos(this.trayectoria.periodos);
        },

        obtenerMapaPeriodos() {
            const mapa = {};
            enriquecerPeriodos(this.trayectoria.periodos).forEach(p => {
                mapa[p.id] = p;
            });
            return mapa;
        },

        obtenerPeriodoPorId(periodoId) {
            return enriquecerPeriodos(this.trayectoria.periodos).find(p => p.id === periodoId) || null;
        },

        obtenerPeriodoDestinoSugerido(periodoIdExcluido) {
            const periodos = this.obtenerPeriodos();
            const idxActual = periodos.findIndex(p => p.id === periodoIdExcluido);
            const otros = periodos.filter(p => p.id !== periodoIdExcluido);
            if (otros.length === 0) return null;

            const activos = otros.filter(p => !p.congelado);
            const candidatos = activos.length > 0 ? activos : otros;

            if (idxActual === -1) return candidatos[0];

            // Preferir el periodo activo más cercano (primero el siguiente, luego el anterior)
            const siguiente = candidatos.find(p => p.index > idxActual);
            if (siguiente) return siguiente;

            const anteriores = candidatos.filter(p => p.index < idxActual);
            if (anteriores.length > 0) return anteriores[anteriores.length - 1];

            return candidatos[0];
        },

        resolverIntento(intento, mapaPeriodos, metadataIntentos) {
            const base = app.obtenerCursoCatalogo(intento.cursoBaseId);
            if (!base) return null;

            const opr = intento.oprId ? app.obtenerOPRCatalogo(intento.oprId) : null;
            const mapaP = mapaPeriodos || this.obtenerMapaPeriodos();
            const periodo = mapaP[intento.periodoId] || null;
            const metaMapa = metadataIntentos || construirMetadataIntentos(this.trayectoria.intentos, mapaP);
            const meta = metaMapa[intento.uid] || {
                numeroIntento: 1,
                totalIntentos: 1,
                tieneIntentoPosterior: false,
                siguienteIntentoUid: null
            };

            return {
                // Datos propios del intento del estudiante
                uid: intento.uid,
                cursoBaseId: intento.cursoBaseId,
                oprId: intento.oprId,
                periodoId: intento.periodoId,
                periodoIndex: periodo ? periodo.index : -1,
                semestreNumero: periodo ? periodo.numero : -1,
                periodo,
                estado: intento.estado,
                nota: intento.nota,
                numeroIntento: meta.numeroIntento,
                totalIntentos: meta.totalIntentos,
                tieneIntentoPosterior: meta.tieneIntentoPosterior,
                siguienteIntentoUid: meta.siguienteIntentoUid,

                // Ficha fija del catálogo (oficial o del OPR seleccionado)
                sigla: opr ? opr.sigla : base.id,
                id: opr ? opr.sigla : base.id,
                baseId: base.id,
                nombre: opr ? opr.nombre : base.nombre,
                cred: opr ? opr.creditos : base.cred,
                sem_orig: base.sem_orig,
                pre: opr ? [...opr.prerrequisitos] : [...base.pre],
                co: [...base.co],
                anual: base.anual,
                periodoAnual: base.periodoAnual || null,
                notaCatalogo: opr ? (opr.nota || null) : (base.nota || null),
                isOPRSlot: Boolean(base.isOPRSlot),
                oprSeleccionado: Boolean(opr),
                oprConfirmado: Boolean(opr && opr.confirmadoProximoSemestre)
            };
        },

        obtenerIntentosResueltos() {
            const mapaPeriodos = this.obtenerMapaPeriodos();
            const metadataIntentos = construirMetadataIntentos(this.trayectoria.intentos, mapaPeriodos);
            const resueltos = [];
            this.trayectoria.intentos.forEach(intento => {
                const r = this.resolverIntento(intento, mapaPeriodos, metadataIntentos);
                if (r) resueltos.push(r);
            });
            return resueltos;
        },

        obtenerIntentosPorPeriodo(periodoId, intentosResueltos) {
            const lista = intentosResueltos || this.obtenerIntentosResueltos();
            return lista.filter(r => r.periodoId === periodoId);
        },

        buscarIntentoResueltoPorUid(uid) {
            const intento = this.trayectoria.intentos.find(it => it.uid === uid);
            if (!intento) return null;
            return this.resolverIntento(intento);
        },

        obtenerRetiroUnicoActivo(excluirUid) {
            const encontrado = this.trayectoria.intentos.find(
                it => it.estado === 'retiro_unico' && it.uid !== excluirUid
            );
            return encontrado ? this.resolverIntento(encontrado) : null;
        },

        cambiarEstadoIntento(uid, nuevoEstado) {
            if (!ESTADOS_INTENTO_VALIDOS.includes(nuevoEstado)) {
                return { ok: false, motivo: 'estado-invalido' };
            }

            const intento = this.trayectoria.intentos.find(it => it.uid === uid);
            if (!intento) {
                return { ok: false, motivo: 'no-encontrado' };
            }

            if (intento.estado === nuevoEstado) {
                return { ok: true, sinCambios: true, estado: nuevoEstado };
            }

            if (nuevoEstado === 'retiro_unico') {
                const existente = this.obtenerRetiroUnicoActivo(uid);
                if (existente) {
                    return {
                        ok: false,
                        motivo: 'retiro-unico-en-uso',
                        intentoExistente: existente
                    };
                }
            }

            intento.estado = nuevoEstado;
            if (nuevoEstado === 'retiro_temprano' || nuevoEstado === 'retiro_unico') {
                intento.nota = null;
            }

            this.guardarEnStorage('guardado');
            return { ok: true, sinCambios: false, estado: nuevoEstado };
        },

        alternarAprobado(uid) {
            const intento = this.trayectoria.intentos.find(it => it.uid === uid);
            if (!intento) {
                return { ok: false, motivo: 'no-encontrado' };
            }

            const siguienteEstado = intento.estado === 'aprobado' ? 'pendiente' : 'aprobado';
            return this.cambiarEstadoIntento(uid, siguienteEstado);
        },

        esEstadoConNota(estadoIntento) {
            return estadoIntento !== 'retiro_temprano' && estadoIntento !== 'retiro_unico';
        },

        parsearNota,

        establecerNotaIntento(uid, valorEntrada) {
            const intento = this.trayectoria.intentos.find(it => it.uid === uid);
            if (!intento) {
                return { ok: false, motivo: 'no-encontrado' };
            }

            if (!this.esEstadoConNota(intento.estado)) {
                return {
                    ok: false,
                    motivo: 'estado-sin-nota',
                    error: 'Los ramos con retiro no llevan nota ni cuentan para el PPA.'
                };
            }

            const resultado = parsearNota(valorEntrada);
            if (!resultado.valida) {
                return {
                    ok: false,
                    motivo: 'nota-invalida',
                    error: resultado.error
                };
            }

            if (intento.nota === resultado.nota) {
                return { ok: true, sinCambios: true, nota: intento.nota };
            }

            intento.nota = resultado.nota;
            this.guardarEnStorage('guardado');
            return { ok: true, sinCambios: false, nota: intento.nota };
        },

        obtenerPeriodoDestinoRetomaSugerido(intentoResuelto) {
            const periodos = this.obtenerPeriodos();
            const posteriores = periodos.filter(p => p.index > intentoResuelto.periodoIndex);
            const activos = posteriores.filter(p => !p.congelado);

            if (intentoResuelto.anual && intentoResuelto.periodoAnual) {
                const compatible = activos.find(p => p.tipo === intentoResuelto.periodoAnual);
                if (compatible) return compatible;
            }

            if (activos.length > 0) return activos[0];
            if (posteriores.length > 0) return posteriores[0];
            return null;
        },

        obtenerPeriodoDestinoMovimientoSugerido(intentoResuelto) {
            const periodos = this.obtenerPeriodos();
            const otros = periodos.filter(p => p.id !== intentoResuelto.periodoId);
            if (otros.length === 0) return null;

            const validos = otros.filter(p => {
                if (p.congelado) return false;
                if (intentoResuelto.anual && intentoResuelto.periodoAnual && p.tipo !== intentoResuelto.periodoAnual) {
                    return false;
                }
                return true;
            });

            const candidatos = validos.length > 0 ? validos : otros;
            const siguiente = candidatos.find(p => p.index > intentoResuelto.periodoIndex);
            if (siguiente) return siguiente;

            const anteriores = candidatos.filter(p => p.index < intentoResuelto.periodoIndex);
            if (anteriores.length > 0) return anteriores[anteriores.length - 1];

            return candidatos[0];
        },

        crearNuevoIntento(uidOrigen, opciones) {
            if (this.trayectoria.intentos.length >= MAX_INTENTOS) {
                return { ok: false, motivo: 'limite-intentos', max: MAX_INTENTOS };
            }

            const origen = this.trayectoria.intentos.find(it => it.uid === uidOrigen);
            if (!origen) {
                return { ok: false, motivo: 'no-encontrado' };
            }

            const opts = opciones || {};
            let destinoPeriodoId = opts.periodoDestinoId || null;
            let nuevoPeriodoCreadoId = null;

            if (opts.insertarTAVDespuesOrigen) {
                if (this.trayectoria.periodos.length >= MAX_PERIODOS) {
                    return { ok: false, motivo: 'limite-periodos', max: MAX_PERIODOS };
                }
                const idxOrigen = this.trayectoria.periodos.findIndex(p => p.id === origen.periodoId);
                if (idxOrigen === -1) {
                    return { ok: false, motivo: 'no-encontrado' };
                }
                const nuevoId = generarNuevoPeriodoId(this.trayectoria.periodos);
                this.trayectoria.periodos.splice(idxOrigen + 1, 0, {
                    id: nuevoId,
                    tipo: 'tav',
                    congelado: false
                });
                destinoPeriodoId = nuevoId;
                nuevoPeriodoCreadoId = nuevoId;
            } else if (opts.crearNuevoSemestre) {
                if (this.trayectoria.periodos.length >= MAX_PERIODOS) {
                    return { ok: false, motivo: 'limite-periodos', max: MAX_PERIODOS };
                }
                const nuevoId = generarNuevoPeriodoId(this.trayectoria.periodos);
                const tipo = determinarSiguienteTipoRegular(this.trayectoria.periodos);
                this.trayectoria.periodos.push({
                    id: nuevoId,
                    tipo,
                    congelado: false
                });
                destinoPeriodoId = nuevoId;
                nuevoPeriodoCreadoId = nuevoId;
            }

            const idxOrigenFinal = this.trayectoria.periodos.findIndex(p => p.id === origen.periodoId);
            const idxDestino = this.trayectoria.periodos.findIndex(p => p.id === destinoPeriodoId);
            if (idxDestino === -1 || idxDestino <= idxOrigenFinal) {
                return { ok: false, motivo: 'destino-invalido' };
            }

            const nuevoUid = generarNuevoIntentoUid(this.trayectoria.intentos, origen.cursoBaseId);
            this.trayectoria.intentos.push({
                uid: nuevoUid,
                cursoBaseId: origen.cursoBaseId,
                oprId: origen.oprId || null,
                periodoId: destinoPeriodoId,
                estado: 'pendiente',
                nota: null
            });

            this.guardarEnStorage('guardado');
            return {
                ok: true,
                uid: nuevoUid,
                periodoId: destinoPeriodoId,
                nuevoPeriodoCreadoId
            };
        },

        eliminarIntento(uid) {
            const index = this.trayectoria.intentos.findIndex(it => it.uid === uid);
            if (index === -1) {
                return { ok: false, motivo: 'no-encontrado' };
            }

            const objetivo = this.trayectoria.intentos[index];
            const intentosMismoCurso = this.trayectoria.intentos.filter(
                it => it.cursoBaseId === objetivo.cursoBaseId
            );

            if (intentosMismoCurso.length <= 1) {
                return { ok: false, motivo: 'unico-registro' };
            }

            this.trayectoria.intentos.splice(index, 1);
            this.guardarEnStorage('guardado');
            return {
                ok: true,
                cursoBaseId: objetivo.cursoBaseId,
                periodoId: objetivo.periodoId
            };
        },

        agregarSemestre() {
            if (this.trayectoria.periodos.length >= MAX_PERIODOS) {
                return { ok: false, motivo: 'limite', max: MAX_PERIODOS };
            }

            const nuevoId = generarNuevoPeriodoId(this.trayectoria.periodos);
            const tipo = determinarSiguienteTipoRegular(this.trayectoria.periodos);

            this.trayectoria.periodos.push({
                id: nuevoId,
                tipo,
                congelado: false
            });

            this.guardarEnStorage('guardado');
            return { ok: true, periodoId: nuevoId };
        },

        insertarTAVDespues(periodoId) {
            if (this.trayectoria.periodos.length >= MAX_PERIODOS) {
                return { ok: false, motivo: 'limite', max: MAX_PERIODOS };
            }

            const index = this.trayectoria.periodos.findIndex(p => p.id === periodoId);
            if (index === -1) {
                return { ok: false, motivo: 'no-encontrado' };
            }

            const nuevoId = generarNuevoPeriodoId(this.trayectoria.periodos);
            this.trayectoria.periodos.splice(index + 1, 0, {
                id: nuevoId,
                tipo: 'tav',
                congelado: false
            });

            this.guardarEnStorage('guardado');
            return { ok: true, periodoId: nuevoId };
        },

        cambiarTipoPeriodo(periodoId, nuevoTipo) {
            if (!TIPOS_PERIODO_VALIDOS.includes(nuevoTipo)) {
                return { ok: false, motivo: 'tipo-invalido' };
            }

            const periodo = this.trayectoria.periodos.find(p => p.id === periodoId);
            if (!periodo) {
                return { ok: false, motivo: 'no-encontrado' };
            }

            if (periodo.tipo === nuevoTipo && !periodo.congelado) {
                return { ok: true, sinCambios: true };
            }

            periodo.tipo = nuevoTipo;
            periodo.congelado = false;
            this.guardarEnStorage('guardado');
            return { ok: true, sinCambios: false };
        },

        establecerCongelado(periodoId, congelado, opciones) {
            const periodo = this.trayectoria.periodos.find(p => p.id === periodoId);
            if (!periodo) {
                return { ok: false, motivo: 'no-encontrado' };
            }

            const nuevoEstado = Boolean(congelado);
            const opts = opciones || {};
            let ramosMovidos = 0;
            let nuevoPeriodoCreadoId = null;

            if (nuevoEstado && opts.crearNuevoSemestre) {
                if (this.trayectoria.periodos.length >= MAX_PERIODOS) {
                    return { ok: false, motivo: 'limite', max: MAX_PERIODOS };
                }
                const nuevoId = generarNuevoPeriodoId(this.trayectoria.periodos);
                const tipo = determinarSiguienteTipoRegular(this.trayectoria.periodos);
                this.trayectoria.periodos.push({
                    id: nuevoId,
                    tipo,
                    congelado: false
                });
                nuevoPeriodoCreadoId = nuevoId;
            }

            const destinoId = nuevoPeriodoCreadoId || opts.destinoPeriodoId || null;

            if (nuevoEstado && destinoId) {
                if (destinoId === periodoId || !this.trayectoria.periodos.some(p => p.id === destinoId)) {
                    return { ok: false, motivo: 'destino-invalido' };
                }
                this.trayectoria.intentos.forEach(it => {
                    if (it.periodoId === periodoId) {
                        it.periodoId = destinoId;
                        ramosMovidos++;
                    }
                });
            }

            const huboCambio = periodo.congelado !== nuevoEstado || ramosMovidos > 0 || Boolean(nuevoPeriodoCreadoId);
            periodo.congelado = nuevoEstado;

            if (huboCambio) {
                this.guardarEnStorage('guardado');
            }

            return {
                ok: true,
                congelado: nuevoEstado,
                ramosMovidos,
                nuevoPeriodoCreadoId
            };
        },

        eliminarPeriodo(periodoId, destinoPeriodoId) {
            if (this.trayectoria.periodos.length <= 1) {
                return { ok: false, motivo: 'ultimo-periodo' };
            }

            const index = this.trayectoria.periodos.findIndex(p => p.id === periodoId);
            if (index === -1) {
                return { ok: false, motivo: 'no-encontrado' };
            }

            const intentosEnPeriodo = this.trayectoria.intentos.filter(it => it.periodoId === periodoId);
            if (intentosEnPeriodo.length > 0) {
                const destinoValido = typeof destinoPeriodoId === 'string' &&
                    destinoPeriodoId !== periodoId &&
                    this.trayectoria.periodos.some(p => p.id === destinoPeriodoId);

                if (!destinoValido) {
                    return { ok: false, motivo: 'destino-requerido', cantidadRamos: intentosEnPeriodo.length };
                }

                this.trayectoria.intentos.forEach(it => {
                    if (it.periodoId === periodoId) {
                        it.periodoId = destinoPeriodoId;
                    }
                });
            }

            this.trayectoria.periodos.splice(index, 1);
            this.guardarEnStorage('guardado');

            return {
                ok: true,
                ramosMovidos: intentosEnPeriodo.length
            };
        },

        reiniciar() {
            this.trayectoria = crearTrayectoriaInicial();
            this.currentOptToEditUid = null;
            this.draggingUid = null;
            this.borrarStorage();
            this.notificarGuardado('reiniciado');
        },

        obtenerUsosOPRPorSigla(excluirCursoBaseId) {
            const resueltos = this.obtenerIntentosResueltos();
            const usos = {};

            resueltos.forEach(it => {
                if (!it.isOPRSlot || !it.oprSeleccionado || !it.oprId) return;
                if (excluirCursoBaseId && it.cursoBaseId === excluirCursoBaseId) return;

                if (!usos[it.oprId]) usos[it.oprId] = [];
                usos[it.oprId].push(it);
            });

            return usos;
        },

        seleccionarOPR(uid, oprId) {
            const intento = this.trayectoria.intentos.find(it => it.uid === uid);
            if (!intento) return false;

            const base = app.obtenerCursoCatalogo(intento.cursoBaseId);
            const opr = app.obtenerOPRCatalogo(oprId);
            if (!base || !base.isOPRSlot || !opr) return false;

            if (intento.oprId === opr.sigla) return false;

            intento.oprId = opr.sigla;
            this.guardarEnStorage('guardado');
            return true;
        },

        limpiarOPR(uid) {
            const intento = this.trayectoria.intentos.find(it => it.uid === uid);
            if (!intento || intento.oprId === null) return false;

            intento.oprId = null;
            this.guardarEnStorage('guardado');
            return true;
        },

        moverIntento(uid, nuevoPeriodoId, afterUid) {
            const existePeriodo = this.trayectoria.periodos.some(p => p.id === nuevoPeriodoId);
            if (!existePeriodo) return false;

            const indexActual = this.trayectoria.intentos.findIndex(it => it.uid === uid);
            if (indexActual === -1) return false;

            const intentoOriginal = this.trayectoria.intentos[indexActual];
            const periodoAnterior = intentoOriginal.periodoId;
            const ordenAnteriorEnDestino = this.trayectoria.intentos
                .filter(it => it.periodoId === nuevoPeriodoId)
                .map(it => it.uid);

            const [movido] = this.trayectoria.intentos.splice(indexActual, 1);
            movido.periodoId = nuevoPeriodoId;

            if (afterUid == null) {
                this.trayectoria.intentos.push(movido);
            } else {
                const afterIndex = this.trayectoria.intentos.findIndex(it => it.uid === afterUid);
                if (afterIndex === -1) {
                    this.trayectoria.intentos.push(movido);
                } else {
                    this.trayectoria.intentos.splice(afterIndex, 0, movido);
                }
            }

            const ordenNuevoEnDestino = this.trayectoria.intentos
                .filter(it => it.periodoId === nuevoPeriodoId)
                .map(it => it.uid);

            const cambioReal = periodoAnterior !== nuevoPeriodoId ||
                ordenAnteriorEnDestino.length !== ordenNuevoEnDestino.length ||
                ordenAnteriorEnDestino.some((id, idx) => ordenNuevoEnDestino[idx] !== id);

            if (cambioReal) {
                this.guardarEnStorage('guardado');
            }

            return true;
        },

        moverIntentoANuevoSemestre(uid) {
            if (this.trayectoria.periodos.length >= MAX_PERIODOS) {
                return { ok: false, motivo: 'limite', max: MAX_PERIODOS };
            }

            const intento = this.trayectoria.intentos.find(it => it.uid === uid);
            if (!intento) {
                return { ok: false, motivo: 'no-encontrado' };
            }

            const nuevoId = generarNuevoPeriodoId(this.trayectoria.periodos);
            const tipo = determinarSiguienteTipoRegular(this.trayectoria.periodos);
            this.trayectoria.periodos.push({
                id: nuevoId,
                tipo,
                congelado: false
            });

            this.moverIntento(uid, nuevoId, null);
            return { ok: true, periodoId: nuevoId };
        },

        exportarRespaldo() {
            const copia = clonarTrayectoria(this.trayectoria);
            return {
                app: APP_ID,
                version: SCHEMA_VERSION,
                exportadoEn: new Date().toISOString(),
                actualizadoEn: copia.actualizadoEn,
                periodos: copia.periodos,
                intentos: copia.intentos
            };
        },

        validarRespaldoJSON,

        importarTrayectoria(trayectoriaValidada) {
            this.trayectoria = clonarTrayectoria(trayectoriaValidada);
            this.draggingUid = null;
            this.currentOptToEditUid = null;
            this.guardarEnStorage('importado');
        }
    };

    app.estado = estado;
})(window.MallaApp);
