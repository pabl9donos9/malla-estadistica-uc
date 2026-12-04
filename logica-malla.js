// Reglas de validación cronológica de prerrequisitos, correquisitos, anualidad, retiro único y cálculo del PPA.
window.MallaApp = window.MallaApp || {};

(function (app) {
    function coincideSigla(intento, siglaBuscada) {
        if (!intento || !siglaBuscada) return false;
        if (intento.sigla === siglaBuscada) return true;
        return !intento.isOPRSlot && intento.cursoBaseId === siglaBuscada;
    }

    function esEstadoValidoComoPrerrequisito(intento) {
        if (!intento) return false;
        if (intento.estado === 'aprobado') return true;
        if (intento.estado === 'pendiente' && !(intento.periodo && intento.periodo.congelado)) {
            return true;
        }
        return false;
    }

    function esEstadoValidoComoCorrequisitoEnMismoPeriodo(intento) {
        if (!intento) return false;
        if (intento.periodo && intento.periodo.congelado) return false;
        return (
            intento.estado === 'aprobado' ||
            intento.estado === 'pendiente' ||
            intento.estado === 'reprobado'
        );
    }

    function satisfacerPrerrequisito(preIntento, intentoDestino) {
        if (!preIntento || !intentoDestino) return false;
        if (preIntento.uid === intentoDestino.uid) return false;
        if (preIntento.periodoIndex < 0 || intentoDestino.periodoIndex < 0) return false;
        return preIntento.periodoIndex < intentoDestino.periodoIndex &&
            esEstadoValidoComoPrerrequisito(preIntento);
    }

    function satisfacerCorrequisito(coIntento, intentoDestino) {
        if (!coIntento || !intentoDestino) return false;
        if (coIntento.uid === intentoDestino.uid) return false;
        if (coIntento.periodoIndex < 0 || intentoDestino.periodoIndex < 0) return false;

        if (coIntento.periodoIndex < intentoDestino.periodoIndex) {
            return esEstadoValidoComoPrerrequisito(coIntento);
        }
        if (coIntento.periodoIndex === intentoDestino.periodoIndex) {
            return esEstadoValidoComoCorrequisitoEnMismoPeriodo(coIntento);
        }
        return false;
    }

    const logica = {
        coincideSigla,
        esEstadoValidoComoPrerrequisito,
        satisfacerPrerrequisito,
        satisfacerCorrequisito,

        validarIntento(intento, intentosResueltos) {
            const errores = [];

            intento.pre.forEach(preSigla => {
                const candidatos = intentosResueltos.filter(
                    r => r.uid !== intento.uid && coincideSigla(r, preSigla)
                );

                if (candidatos.length === 0) {
                    const esOprCatalogo = typeof app.obtenerOPRCatalogo === 'function' &&
                        Boolean(app.obtenerOPRCatalogo(preSigla));
                    errores.push(
                        esOprCatalogo
                            ? `Falta agregar OPR pre-requisito: ${preSigla}`
                            : `Pre-requisito no está en malla: ${preSigla}`
                    );
                    return;
                }

                const cumplido = candidatos.some(r => satisfacerPrerrequisito(r, intento));
                if (cumplido) return;

                const anteriores = candidatos.filter(r => r.periodoIndex < intento.periodoIndex);
                if (anteriores.length > 0) {
                    if (anteriores.some(r => r.estado === 'reprobado')) {
                        errores.push(`Pre-requisito ${preSigla} reprobado sin aprobación previa`);
                    } else if (anteriores.some(r => r.estado === 'retiro_temprano' || r.estado === 'retiro_unico')) {
                        errores.push(`Pre-requisito ${preSigla} retirado sin aprobación previa`);
                    } else {
                        errores.push(`Pre-requisito ${preSigla} está en un semestre congelado`);
                    }
                } else {
                    errores.push(`Falta pre-requisito antes de este periodo: ${preSigla}`);
                }
            });

            intento.co.forEach(coSigla => {
                const candidatos = intentosResueltos.filter(
                    r => r.uid !== intento.uid && coincideSigla(r, coSigla)
                );

                if (candidatos.length === 0) {
                    errores.push(`Co-requisito no está en malla: ${coSigla}`);
                    return;
                }

                const cumplido = candidatos.some(r => satisfacerCorrequisito(r, intento));
                if (cumplido) return;

                const previosOMismo = candidatos.filter(r => r.periodoIndex <= intento.periodoIndex);
                if (previosOMismo.length > 0) {
                    if (previosOMismo.some(r => r.periodo && r.periodo.congelado)) {
                        errores.push(`Co-requisito ${coSigla} está en un semestre congelado`);
                    } else if (previosOMismo.some(r => r.estado === 'retiro_temprano' || r.estado === 'retiro_unico')) {
                        errores.push(`Co-requisito ${coSigla} retirado: debes aprobarlo antes o cursarlo aquí`);
                    } else {
                        errores.push(`Co-requisito ${coSigla} reprobado antes: debes aprobarlo antes o cursarlo aquí`);
                    }
                } else {
                    errores.push(`Falta co-requisito (mismo periodo o antes): ${coSigla}`);
                }
            });

            const duplicadoMismoPeriodo = intentosResueltos.some(
                r => r.uid !== intento.uid &&
                    r.cursoBaseId === intento.cursoBaseId &&
                    r.periodoId === intento.periodoId
            );
            if (duplicadoMismoPeriodo) {
                errores.push('Ya existe otro intento de este ramo en el mismo periodo');
            }

            if (intento.periodo && intento.periodo.congelado) {
                errores.push('Semestre congelado: mueve este ramo a un periodo activo');
            } else if (
                intento.anual &&
                intento.periodoAnual &&
                intento.periodo &&
                intento.periodo.tipo !== intento.periodoAnual
            ) {
                const periodoEsperado = intento.periodoAnual === 'otono'
                    ? '1° Sem (Otoño)'
                    : '2° Sem (Primavera)';
                errores.push(`Ramo anual: solo en ${periodoEsperado}`);
            }

            return errores;
        },

        esColumnaValidaParaIntento(intento, periodo) {
            if (periodo && periodo.congelado) {
                return false;
            }
            if (
                intento.anual &&
                intento.periodoAnual &&
                periodo &&
                periodo.tipo !== intento.periodoAnual
            ) {
                return false;
            }
            return true;
        },

        esFlechaInvalida(origenIntento, destinoIntento, tipo) {
            if (tipo === 'co') {
                return !satisfacerCorrequisito(origenIntento, destinoIntento);
            }
            return !satisfacerPrerrequisito(origenIntento, destinoIntento);
        },

        clasificarRelacion(intentoSeleccionado, otroIntento) {
            if (otroIntento.uid === intentoSeleccionado.uid) {
                return 'self';
            }
            if (otroIntento.cursoBaseId === intentoSeleccionado.cursoBaseId) {
                return 'sibling';
            }
            if (intentoSeleccionado.pre.some(sigla => coincideSigla(otroIntento, sigla))) {
                return 'pre';
            }
            if (
                intentoSeleccionado.co.some(sigla => coincideSigla(otroIntento, sigla)) ||
                otroIntento.co.some(sigla => coincideSigla(intentoSeleccionado, sigla))
            ) {
                return 'co';
            }
            if (otroIntento.pre.some(sigla => coincideSigla(intentoSeleccionado, sigla))) {
                return 'post';
            }
            return 'none';
        },

        calcularResumenAcademico(intentosResueltos) {
            const lista = Array.isArray(intentosResueltos) ? intentosResueltos : [];
            let sumaPonderada = 0;
            let creditosPpa = 0;
            let intentosEnPpa = 0;
            let reprobadosEnPpa = 0;
            let notasSinCreditos = 0;
            const cursosPpa = new Set();
            let retiroUnicoIntento = null;

            const intentosPorCursoBase = {};

            lista.forEach(intento => {
                if (!intentosPorCursoBase[intento.cursoBaseId]) {
                    intentosPorCursoBase[intento.cursoBaseId] = [];
                }
                intentosPorCursoBase[intento.cursoBaseId].push(intento);

                if (intento.estado === 'retiro_unico' && !retiroUnicoIntento) {
                    retiroUnicoIntento = intento;
                }

                // PPA: incluye todos los intentos con nota ingresada (aprobados, reprobados, etc.),
                // excluye retiros (retiro temprano y retiro único) y ramos sin nota.
                if (
                    intento.estado === 'retiro_temprano' ||
                    intento.estado === 'retiro_unico'
                ) {
                    return;
                }

                if (typeof intento.nota !== 'number' || !Number.isFinite(intento.nota)) {
                    return;
                }

                if (typeof intento.cred !== 'number' || intento.cred <= 0) {
                    notasSinCreditos++;
                    return;
                }

                sumaPonderada += intento.nota * intento.cred;
                creditosPpa += intento.cred;
                intentosEnPpa++;
                cursosPpa.add(intento.cursoBaseId);
                if (intento.estado === 'reprobado') {
                    reprobadosEnPpa++;
                }
            });

            const ppa = creditosPpa > 0 ? sumaPonderada / creditosPpa : null;
            const ppaFormateado = ppa !== null ? ppa.toFixed(2).replace('.', ',') : '—';

            // Progreso de carrera: cuenta cada ramo obligatorio del catálogo una sola vez
            const catalogo = Array.isArray(app.MALLA_BASE) ? app.MALLA_BASE : [];
            let creditosAprobados = 0;
            let creditosTotales = 0;
            let ramosAprobados = 0;

            catalogo.forEach(cursoBase => {
                const intentosCurso = intentosPorCursoBase[cursoBase.id] || [];
                const aprobados = intentosCurso.filter(it => it.estado === 'aprobado');

                if (aprobados.length > 0) {
                    const ultimoAprobado = aprobados[aprobados.length - 1];
                    const cred = typeof ultimoAprobado.cred === 'number' ? ultimoAprobado.cred : cursoBase.cred;
                    creditosAprobados += cred;
                    creditosTotales += cred;
                    ramosAprobados++;
                } else {
                    const ultimoIntento = intentosCurso.length > 0 ? intentosCurso[intentosCurso.length - 1] : null;
                    const cred = ultimoIntento && typeof ultimoIntento.cred === 'number'
                        ? ultimoIntento.cred
                        : cursoBase.cred;
                    creditosTotales += cred;
                }
            });

            const porcentajeAvance = creditosTotales > 0
                ? Math.min(100, Math.round((creditosAprobados / creditosTotales) * 100))
                : 0;

            return {
                ppa,
                ppaFormateado,
                sumaPonderada,
                creditosPpa,
                intentosEnPpa,
                cursosUnicosEnPpa: cursosPpa.size,
                reprobadosEnPpa,
                notasSinCreditos,
                creditosAprobados,
                creditosTotales,
                porcentajeAvance,
                ramosAprobados,
                ramosTotales: catalogo.length,
                retiroUnicoUsado: Boolean(retiroUnicoIntento),
                retiroUnicoIntento
            };
        }
    };

    app.logica = logica;
})(window.MallaApp);
