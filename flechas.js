// Motor vectorial (SVG) de flechas inteligentes por foco y modo global suave.
// - Foco (hover o toque): muestra solo las flechas conectadas al ramo con colores semánticos
//   (azul prerrequisitos, verde desbloquea, morado punteado correquisitos, rojo error).
// - Modo global opcional ("Mostrar todas las flechas"): líneas suaves semitransparentes
//   que se intensifican al enfocar un ramo.
// - Distribución de puertos en los bordes de las tarjetas y curvas limpias sin tapar textos.
window.MallaApp = window.MallaApp || {};

(function (app) {
    const SVG_NS = 'http://www.w3.org/2000/svg';

    const COLORES = {
        focusPre: '#2563eb',     // Azul: prerrequisitos
        focusPost: '#16a34a',    // Verde: ramos que desbloquea
        focusCo: '#9333ea',      // Morado punteado: correquisitos
        focusError: '#dc2626',   // Rojo: conexión con error / incumplida
        globalPre: '#64748b',    // Gris azulado suave (modo global)
        globalCo: '#8b5cf6',     // Morado suave (modo global)
        globalError: '#ef4444'   // Rojo suave (modo global)
    };

    let focoUid = null;
    let suspendido = false;
    let rafId = null;
    let resizeObserver = null;
    let observadoresIniciados = false;

    function crearElementoSvg(tag, attrs) {
        const el = document.createElementNS(SVG_NS, tag);
        if (attrs) {
            Object.keys(attrs).forEach(k => {
                if (attrs[k] !== undefined && attrs[k] !== null) {
                    el.setAttribute(k, String(attrs[k]));
                }
            });
        }
        return el;
    }

    // Calcula coordenadas estables respecto a .board-wrapper sin verse afectadas por transform: scale()
    function obtenerRectRelativo(el, wrapper) {
        let x = 0;
        let y = 0;
        let actual = el;
        let llegoAlWrapper = false;

        while (actual) {
            if (actual === wrapper) {
                llegoAlWrapper = true;
                break;
            }
            x += actual.offsetLeft || 0;
            y += actual.offsetTop || 0;
            actual = actual.offsetParent;
        }

        if (llegoAlWrapper) {
            const width = el.offsetWidth;
            const height = el.offsetHeight;
            return {
                left: x,
                top: y,
                right: x + width,
                bottom: y + height,
                width,
                height,
                cx: x + width / 2,
                cy: y + height / 2
            };
        }

        const rEl = el.getBoundingClientRect();
        const rWrap = wrapper.getBoundingClientRect();
        const left = rEl.left - rWrap.left;
        const top = rEl.top - rWrap.top;
        return {
            left,
            top,
            right: left + rEl.width,
            bottom: top + rEl.height,
            width: rEl.width,
            height: rEl.height,
            cx: left + rEl.width / 2,
            cy: top + rEl.height / 2
        };
    }

    function construirDefs() {
        const defs = crearElementoSvg('defs');
        const marcadores = [
            { id: 'arrow-focus-pre', color: COLORES.focusPre, size: 10 },
            { id: 'arrow-focus-post', color: COLORES.focusPost, size: 10 },
            { id: 'arrow-focus-co', color: COLORES.focusCo, size: 10 },
            { id: 'arrow-focus-error', color: COLORES.focusError, size: 10 },
            { id: 'arrow-global-pre', color: COLORES.globalPre, size: 8 },
            { id: 'arrow-global-co', color: COLORES.globalCo, size: 8 },
            { id: 'arrow-global-error', color: COLORES.globalError, size: 9 }
        ];

        marcadores.forEach(m => {
            const h = Math.round(m.size * 0.8);
            const marker = crearElementoSvg('marker', {
                id: m.id,
                viewBox: '0 0 10 8',
                markerWidth: m.size,
                markerHeight: h,
                refX: '8.4',
                refY: '4',
                orient: 'auto',
                markerUnits: 'userSpaceOnUse'
            });
            const tip = crearElementoSvg('path', {
                d: 'M 0.8 0.8 L 9.2 4 L 0.8 7.2 L 2.5 4 z',
                fill: m.color
            });
            marker.appendChild(tip);
            defs.appendChild(marker);
        });

        return defs;
    }

    function seleccionarOrigenPrerrequisito(candidatos, destino) {
        const validos = candidatos
            .filter(r => app.logica.satisfacerPrerrequisito(r, destino))
            .sort((a, b) => b.periodoIndex - a.periodoIndex);

        if (validos.length > 0) {
            return { origen: validos[0], isInvalid: false };
        }

        const anteriores = candidatos
            .filter(r => r.periodoIndex < destino.periodoIndex)
            .sort((a, b) => b.periodoIndex - a.periodoIndex);

        if (anteriores.length > 0) {
            return { origen: anteriores[0], isInvalid: true };
        }

        const posterioresOMismo = candidatos
            .slice()
            .sort((a, b) => a.periodoIndex - b.periodoIndex);

        return { origen: posterioresOMismo[0], isInvalid: true };
    }

    function seleccionarOrigenCorrequisito(candidatos, destino) {
        const validos = candidatos.filter(r => app.logica.satisfacerCorrequisito(r, destino));
        if (validos.length > 0) {
            const mismoPeriodo = validos.find(r => r.periodoIndex === destino.periodoIndex);
            if (mismoPeriodo) {
                return { origen: mismoPeriodo, isInvalid: false };
            }
            validos.sort((a, b) => b.periodoIndex - a.periodoIndex);
            return { origen: validos[0], isInvalid: false };
        }

        const previosOMismo = candidatos
            .filter(r => r.periodoIndex <= destino.periodoIndex)
            .sort((a, b) => b.periodoIndex - a.periodoIndex);

        if (previosOMismo.length > 0) {
            return { origen: previosOMismo[0], isInvalid: true };
        }

        const posteriores = candidatos
            .slice()
            .sort((a, b) => a.periodoIndex - b.periodoIndex);

        return { origen: posteriores[0], isInvalid: true };
    }

    function construirConexiones(intentosResueltos, cardMap) {
        const conexiones = [];

        intentosResueltos.forEach(destino => {
            if (!cardMap[destino.uid]) return;

            destino.pre.forEach(preSigla => {
                const candidatos = intentosResueltos.filter(
                    r => r.uid !== destino.uid && cardMap[r.uid] && app.logica.coincideSigla(r, preSigla)
                );
                if (candidatos.length === 0) return;

                const { origen, isInvalid } = seleccionarOrigenPrerrequisito(candidatos, destino);
                if (!origen) return;

                conexiones.push({
                    id: `pre:${origen.uid}->${destino.uid}`,
                    fromUid: origen.uid,
                    toUid: destino.uid,
                    kind: 'pre',
                    isInvalid,
                    fromCol: origen.periodoIndex,
                    toCol: destino.periodoIndex
                });
            });

            destino.co.forEach(coSigla => {
                const candidatos = intentosResueltos.filter(
                    r => r.uid !== destino.uid && cardMap[r.uid] && app.logica.coincideSigla(r, coSigla)
                );
                if (candidatos.length === 0) return;

                const { origen, isInvalid } = seleccionarOrigenCorrequisito(candidatos, destino);
                if (!origen) return;

                conexiones.push({
                    id: `co:${origen.uid}->${destino.uid}`,
                    fromUid: origen.uid,
                    toUid: destino.uid,
                    kind: 'co',
                    isInvalid,
                    fromCol: origen.periodoIndex,
                    toCol: destino.periodoIndex
                });
            });
        });

        return conexiones;
    }

    function asignarPuertos(conexiones, rectMap) {
        const grupos = {};

        function registrarPuerto(uid, side, edge, role, otherRect, selfRect) {
            const key = `${uid}:${side}`;
            if (!grupos[key]) grupos[key] = [];

            const dx = Math.max(40, Math.abs(otherRect.cx - selfRect.cx));
            const dy = otherRect.cy - selfRect.cy;
            const angulo = edge.fromCol === edge.toCol
                ? (dy >= 0 ? Math.PI / 2 - 0.01 : -Math.PI / 2 + 0.01)
                : Math.atan2(dy, dx);

            grupos[key].push({
                edge,
                role,
                angulo,
                otherCy: otherRect.cy,
                span: Math.abs(edge.toCol - edge.fromCol)
            });
        }

        conexiones.forEach(edge => {
            const rFrom = rectMap[edge.fromUid];
            const rTo = rectMap[edge.toUid];
            if (!rFrom || !rTo) return;

            if (edge.fromCol < edge.toCol) {
                edge.fromSide = 'right';
                edge.toSide = 'left';
            } else if (edge.fromCol === edge.toCol) {
                edge.fromSide = 'right';
                edge.toSide = 'right';
            } else {
                edge.fromSide = 'left';
                edge.toSide = 'right';
            }

            registrarPuerto(edge.fromUid, edge.fromSide, edge, 'start', rTo, rFrom);
            registrarPuerto(edge.toUid, edge.toSide, edge, 'end', rFrom, rTo);
        });

        Object.keys(grupos).forEach(key => {
            const lista = grupos[key];
            const uid = key.slice(0, key.lastIndexOf(':'));
            const side = key.slice(key.lastIndexOf(':') + 1);
            const rect = rectMap[uid];
            if (!rect) return;

            // Ordenar puertos por ángulo/altura del extremo opuesto para minimizar cruces
            lista.sort((a, b) => {
                if (Math.abs(a.angulo - b.angulo) > 0.02) {
                    return a.angulo - b.angulo;
                }
                if (Math.abs(a.otherCy - b.otherCy) > 1) {
                    return a.otherCy - b.otherCy;
                }
                return a.span - b.span;
            });

            const total = lista.length;
            const pad = Math.min(18, rect.height * 0.22);
            const usable = Math.max(0, rect.height - 2 * pad);
            const spread = total <= 1 ? 0 : Math.min(usable, (total - 1) * 14);
            const topStart = rect.top + rect.height / 2 - spread / 2;

            lista.forEach((item, idx) => {
                const y = total <= 1
                    ? rect.top + rect.height / 2
                    : topStart + (spread * idx) / (total - 1);

                if (item.role === 'start') {
                    item.edge.startX = side === 'right' ? rect.right + 2 : rect.left - 2;
                    item.edge.startY = y;
                } else {
                    item.edge.endX = side === 'left' ? rect.left - 3 : rect.right + 3;
                    item.edge.endY = y;
                }
            });
        });
    }

    function construirPath(edge, rectMap, boardHeight, sameColCounters) {
        const rFrom = rectMap[edge.fromUid];
        const rTo = rectMap[edge.toUid];
        const { startX, startY, endX, endY, fromCol, toCol } = edge;

        // Caso 1: Misma columna (ej. correquisito en el mismo semestre) -> arco limpio en el canal derecho
        if (fromCol === toCol) {
            const lane = sameColCounters[fromCol] || 0;
            sameColCounters[fromCol] = lane + 1;
            const baseRight = Math.max(rFrom.right, rTo.right);
            const arcOut = 20 + lane * 10;
            const ctrlX = baseRight + arcOut;
            return `M ${startX.toFixed(1)},${startY.toFixed(1)} C ${ctrlX.toFixed(1)},${startY.toFixed(1)} ${ctrlX.toFixed(1)},${endY.toFixed(1)} ${endX.toFixed(1)},${endY.toFixed(1)}`;
        }

        const span = Math.abs(toCol - fromCol);
        const dir = toCol > fromCol ? 1 : -1;

        // Caso 2: Columnas adyacentes -> curva S completamente contenida en el canal entre columnas
        if (span === 1) {
            const dx = Math.max(16, Math.abs(endX - startX));
            const cp = Math.min(48, Math.max(18, dx * 0.48));
            const c1x = startX + dir * cp;
            const c2x = endX - dir * cp;
            return `M ${startX.toFixed(1)},${startY.toFixed(1)} C ${c1x.toFixed(1)},${startY.toFixed(1)} ${c2x.toFixed(1)},${endY.toFixed(1)} ${endX.toFixed(1)},${endY.toFixed(1)}`;
        }

        // Caso 3: Salto de 2 o más columnas -> curva suave escalonada por distancia y puerto
        const dx = Math.abs(endX - startX);
        const dy = endY - startY;
        const cpX = Math.min(185, Math.max(54, dx * 0.34));
        const c1x = startX + dir * cpX;
        const c2x = endX - dir * cpX;

        if (Math.abs(dy) < 38) {
            const portDelta = startY - rFrom.cy;
            const midY = (startY + endY) / 2;
            let sign;
            if (portDelta < -2) {
                sign = -1;
            } else if (portDelta > 2) {
                sign = 1;
            } else {
                sign = midY < boardHeight * 0.48 ? -1 : 1;
            }
            const arch = sign * Math.min(68, 22 + (span - 2) * 14);
            return `M ${startX.toFixed(1)},${startY.toFixed(1)} C ${c1x.toFixed(1)},${(startY + arch).toFixed(1)} ${c2x.toFixed(1)},${(endY + arch).toFixed(1)} ${endX.toFixed(1)},${endY.toFixed(1)}`;
        }

        const lift = Math.min(28, (span - 2) * 8) * (dy > 0 ? -1 : 1);
        return `M ${startX.toFixed(1)},${startY.toFixed(1)} C ${c1x.toFixed(1)},${(startY + lift).toFixed(1)} ${c2x.toFixed(1)},${(endY + lift).toFixed(1)} ${endX.toFixed(1)},${endY.toFixed(1)}`;
    }

    function obtenerEstiloFlecha(edge, esFoco, hayFocoActivo) {
        if (esFoco) {
            if (edge.isInvalid) {
                return {
                    stroke: COLORES.focusError,
                    marker: 'url(#arrow-focus-error)',
                    width: 2.6,
                    opacity: 0.96,
                    dasharray: edge.kind === 'co' ? '6 4' : null,
                    conHalo: true,
                    conPuntoOrigen: true
                };
            }
            if (edge.kind === 'co') {
                return {
                    stroke: COLORES.focusCo,
                    marker: 'url(#arrow-focus-co)',
                    width: 2.5,
                    opacity: 0.95,
                    dasharray: '6 4',
                    conHalo: true,
                    conPuntoOrigen: true
                };
            }
            if (edge.toUid === focoUid) {
                return {
                    stroke: COLORES.focusPre,
                    marker: 'url(#arrow-focus-pre)',
                    width: 2.6,
                    opacity: 0.95,
                    dasharray: null,
                    conHalo: true,
                    conPuntoOrigen: true
                };
            }
            return {
                stroke: COLORES.focusPost,
                marker: 'url(#arrow-focus-post)',
                width: 2.6,
                opacity: 0.95,
                dasharray: null,
                conHalo: true,
                conPuntoOrigen: true
            };
        }

        // Modo global (fondo suave, se atenúa aún más cuando hay un ramo en foco)
        if (edge.isInvalid) {
            return {
                stroke: COLORES.globalError,
                marker: 'url(#arrow-global-error)',
                width: hayFocoActivo ? 1.5 : 2.1,
                opacity: hayFocoActivo ? 0.2 : 0.62,
                dasharray: edge.kind === 'co' ? '5 4' : null,
                conHalo: false,
                conPuntoOrigen: false
            };
        }
        if (edge.kind === 'co') {
            return {
                stroke: COLORES.globalCo,
                marker: 'url(#arrow-global-co)',
                width: hayFocoActivo ? 1.3 : 1.7,
                opacity: hayFocoActivo ? 0.12 : 0.36,
                dasharray: '5 4',
                conHalo: false,
                conPuntoOrigen: false
            };
        }
        return {
            stroke: COLORES.globalPre,
            marker: 'url(#arrow-global-pre)',
            width: hayFocoActivo ? 1.2 : 1.6,
            opacity: hayFocoActivo ? 0.1 : 0.28,
            dasharray: null,
            conHalo: false,
            conPuntoOrigen: false
        };
    }

    function dibujarFlechaEnCapa(capa, pathD, edge, estilo) {
        if (estilo.conHalo) {
            capa.appendChild(crearElementoSvg('path', {
                d: pathD,
                fill: 'none',
                stroke: '#ffffff',
                'stroke-width': estilo.width + 2.8,
                'stroke-linecap': 'round',
                opacity: '0.78',
                class: 'arrow-halo'
            }));
        }

        const attrsPath = {
            d: pathD,
            fill: 'none',
            stroke: estilo.stroke,
            'stroke-width': estilo.width,
            'stroke-linecap': 'round',
            opacity: estilo.opacity,
            'marker-end': estilo.marker,
            class: estilo.conHalo ? 'arrow-path arrow-path-focus' : 'arrow-path arrow-path-global'
        };
        if (estilo.dasharray) {
            attrsPath['stroke-dasharray'] = estilo.dasharray;
        }
        capa.appendChild(crearElementoSvg('path', attrsPath));

        if (estilo.conPuntoOrigen) {
            capa.appendChild(crearElementoSvg('circle', {
                cx: edge.startX.toFixed(1),
                cy: edge.startY.toFixed(1),
                r: '3.2',
                fill: estilo.stroke,
                stroke: '#ffffff',
                'stroke-width': '1.3',
                opacity: estilo.opacity
            }));
        }
    }

    const flechas = {
        inicializarObservadores() {
            if (observadoresIniciados) return;
            observadoresIniciados = true;

            const board = document.getElementById('board');
            const scrollContainer = document.getElementById('scroll-container');

            if (typeof window.ResizeObserver === 'function' && board) {
                resizeObserver = new window.ResizeObserver(() => {
                    this.programarRedibujo();
                });
                resizeObserver.observe(board);
            }

            if (scrollContainer) {
                scrollContainer.addEventListener('scroll', () => {
                    this.sincronizarDimensionesSvg();
                }, { passive: true });
            }
        },

        sincronizarDimensionesSvg() {
            const svg = document.getElementById('arrows-svg');
            const board = document.getElementById('board');
            const wrapper = svg ? svg.parentElement : null;
            if (!svg || !board || !wrapper) return;

            const width = Math.max(wrapper.scrollWidth, board.scrollWidth);
            const height = Math.max(wrapper.scrollHeight, board.scrollHeight);
            if (svg.dataset.w !== String(width) || svg.dataset.h !== String(height)) {
                this.programarRedibujo();
            }
        },

        establecerFoco(uid) {
            const nuevoFoco = uid || null;
            if (focoUid === nuevoFoco) return;
            focoUid = nuevoFoco;
            this.dibujar();
        },

        obtenerFoco() {
            return focoUid;
        },

        limpiarFoco() {
            if (focoUid === null) return;
            focoUid = null;
            this.dibujar();
        },

        establecerSuspendido(valor) {
            suspendido = Boolean(valor);
            if (suspendido) {
                this.limpiar();
            } else {
                this.programarRedibujo();
            }
        },

        programarRedibujo() {
            if (rafId !== null) return;
            rafId = window.requestAnimationFrame(() => {
                rafId = null;
                this.dibujar();
            });
        },

        limpiar() {
            if (rafId !== null) {
                window.cancelAnimationFrame(rafId);
                rafId = null;
            }
            const svg = document.getElementById('arrows-svg');
            if (svg) svg.innerHTML = '';
        },

        dibujar() {
            const svg = document.getElementById('arrows-svg');
            const board = document.getElementById('board');
            const wrapper = svg ? svg.parentElement : null;
            if (!svg || !board || !wrapper) return;

            if (suspendido) {
                svg.innerHTML = '';
                return;
            }

            const modoGlobal = Boolean(app.estado.showArrows);
            if (!modoGlobal && !focoUid) {
                svg.innerHTML = '';
                return;
            }

            const cards = [...board.querySelectorAll('.card')];
            const cardMap = {};
            cards.forEach(c => {
                if (c.dataset.uid) cardMap[c.dataset.uid] = c;
            });

            // Si el ramo en foco ya no está en el DOM, limpiarlo
            if (focoUid && !cardMap[focoUid]) {
                focoUid = null;
                if (!modoGlobal) {
                    svg.innerHTML = '';
                    return;
                }
            }

            const width = Math.max(wrapper.scrollWidth, board.scrollWidth);
            const height = Math.max(wrapper.scrollHeight, board.scrollHeight);
            svg.style.width = `${width}px`;
            svg.style.height = `${height}px`;
            svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
            svg.dataset.w = String(width);
            svg.dataset.h = String(height);

            const intentosResueltos = app.estado.obtenerIntentosResueltos();
            const todasConexiones = construirConexiones(intentosResueltos, cardMap);

            const conexionesVisibles = modoGlobal
                ? todasConexiones
                : todasConexiones.filter(edge => edge.fromUid === focoUid || edge.toUid === focoUid);

            svg.innerHTML = '';
            if (conexionesVisibles.length === 0) return;

            const rectMap = {};
            conexionesVisibles.forEach(edge => {
                if (!rectMap[edge.fromUid]) {
                    rectMap[edge.fromUid] = obtenerRectRelativo(cardMap[edge.fromUid], wrapper);
                }
                if (!rectMap[edge.toUid]) {
                    rectMap[edge.toUid] = obtenerRectRelativo(cardMap[edge.toUid], wrapper);
                }
            });

            asignarPuertos(conexionesVisibles, rectMap);

            svg.appendChild(construirDefs());

            const capaGlobal = crearElementoSvg('g', { class: 'arrows-layer-global' });
            const capaFoco = crearElementoSvg('g', { class: 'arrows-layer-focus' });
            const sameColCounters = {};
            const hayFocoActivo = Boolean(focoUid);

            // Primero dibujar flechas de fondo y luego las de foco para mantener orden visual limpio
            const fondo = [];
            const enfocadas = [];
            conexionesVisibles.forEach(edge => {
                const esFoco = hayFocoActivo && (edge.fromUid === focoUid || edge.toUid === focoUid);
                if (esFoco) {
                    enfocadas.push(edge);
                } else {
                    fondo.push(edge);
                }
            });

            fondo.forEach(edge => {
                const pathD = construirPath(edge, rectMap, height, sameColCounters);
                const estilo = obtenerEstiloFlecha(edge, false, hayFocoActivo);
                dibujarFlechaEnCapa(capaGlobal, pathD, edge, estilo);
            });

            enfocadas.forEach(edge => {
                const pathD = construirPath(edge, rectMap, height, sameColCounters);
                const estilo = obtenerEstiloFlecha(edge, true, hayFocoActivo);
                dibujarFlechaEnCapa(capaFoco, pathD, edge, estilo);
            });

            svg.appendChild(capaGlobal);
            svg.appendChild(capaFoco);
        }
    };

    app.flechas = flechas;
})(window.MallaApp);
