// Renderizado del tablero (periodos, menús de semestre y tarjeta, estados, recursado, arrastrar/soltar, radar y modales).
window.MallaApp = window.MallaApp || {};

(function (app) {
    let accionConfirmarPendiente = null;
    let dialogSeq = 0;
    let menuAbiertoPeriodoId = null;
    let menuAbiertoTarjetaUid = null;
    let editorNotaActivo = null;
    let focoFijadoUid = null;
    let focoHoverUid = null;
    let ultimoMapaIntentos = {};
    let oprFiltroActivo = 'todos';
    let oprBusquedaTexto = '';

    const ESTADOS_CONFIG = [
        { valor: 'pendiente', icono: '○', etiqueta: 'Pendiente / En curso' },
        { valor: 'aprobado', icono: '✓', etiqueta: 'Aprobado' },
        { valor: 'reprobado', icono: '✕', etiqueta: 'Reprobado' },
        { valor: 'retiro_temprano', icono: '↩', etiqueta: 'Retiro temprano' },
        { valor: 'retiro_unico', icono: '★', etiqueta: 'Retiro único' }
    ];

    function escaparHtml(texto) {
        return String(texto == null ? '' : texto)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatearNota(nota) {
        if (typeof nota !== 'number' || !Number.isFinite(nota)) return '';
        return nota.toFixed(1).replace('.', ',');
    }

    function normalizarTextoBusqueda(texto) {
        return String(texto == null ? '' : texto)
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();
    }

    function obtenerEtiquetaEstadoCorta(estado) {
        if (estado === 'aprobado') return 'Aprobado';
        if (estado === 'reprobado') return 'Reprobado';
        if (estado === 'retiro_temprano') return 'Retiro temprano';
        if (estado === 'retiro_unico') return 'Retiro único';
        return 'Pendiente';
    }

    function describirUsoOPR(uso) {
        const periodoTexto = uso.periodo ? uso.periodo.titulo : 'otro periodo';
        const estadoExtra = uso.estado && uso.estado !== 'pendiente'
            ? ` · ${obtenerEtiquetaEstadoCorta(uso.estado)}`
            : '';
        return `${uso.cursoBaseId} (${periodoTexto}${estadoExtra})`;
    }

    function getDragAfterElement(container, y) {
        const draggableElements = [...container.querySelectorAll('.card:not(.dragging)')];
        return draggableElements.reduce((closest, child) => {
            const box = child.getBoundingClientRect();
            const offset = y - box.top - box.height / 2;
            if (offset < 0 && offset > closest.offset) {
                return { offset: offset, element: child };
            }
            return closest;
        }, { offset: Number.NEGATIVE_INFINITY }).element;
    }

    function construirListaRamosChips(intentosPeriodo) {
        const chips = intentosPeriodo.map(it =>
            `<span class="dialog-course-chip" title="${escaparHtml(it.nombre)}">${escaparHtml(it.sigla)}</span>`
        ).join('');
        return `<div class="dialog-course-chips">${chips}</div>`;
    }

    function construirOpcionesDestinoHtml(periodos, periodoExcluidoId, sugeridoId, incluirCrearNuevo) {
        const otros = periodos.filter(p => p.id !== periodoExcluidoId);
        let opciones = otros.map(p => {
            const selected = sugeridoId && p.id === sugeridoId ? ' selected' : '';
            return `<option value="${escaparHtml(p.id)}"${selected}>${escaparHtml(p.etiquetaCompleta)}</option>`;
        }).join('');

        if (incluirCrearNuevo && periodos.length < app.estado.MAX_PERIODOS) {
            const selectedNuevo = !sugeridoId ? ' selected' : '';
            opciones += `<option value="__NUEVO_SEMESTRE__"${selectedNuevo}>+ Crear un nuevo semestre al final</option>`;
        }

        return opciones;
    }

    function describirCompatibilidadPeriodo(intento, periodo) {
        if (!periodo) return null;
        if (periodo.congelado) {
            return {
                valido: false,
                etiquetaCorta: 'Congelado',
                advertencia: `${periodo.titulo} está marcado como Congelado. El ramo quedará con alerta hasta que reactives o cambies de periodo.`
            };
        }
        if (intento.anual && intento.periodoAnual && periodo.tipo !== intento.periodoAnual) {
            const esperado = intento.periodoAnual === 'otono' ? '1° Sem (Otoño)' : '2° Sem (Primavera)';
            return {
                valido: false,
                etiquetaCorta: `Solo ${esperado}`,
                advertencia: `Este ramo es anual y solo se dicta en ${esperado}. Si lo ubicas en ${periodo.etiquetaCompleta}, se mostrará una alerta.`
            };
        }
        return { valido: true, etiquetaCorta: '', advertencia: '' };
    }

    function actualizarBannerFoco(intentoFijado) {
        const banner = document.getElementById('focus-banner');
        const label = document.getElementById('focus-banner-text');
        if (!banner || !label) return;

        if (!intentoFijado) {
            banner.hidden = true;
            label.textContent = '';
            return;
        }

        label.textContent = `Foco fijo: ${intentoFijado.nombre} (${intentoFijado.sigla})`;
        banner.hidden = false;
    }

    function aplicarEstadoVisualFoco(uidActivo, esFijado) {
        const cards = document.querySelectorAll('.card');
        cards.forEach(c => {
            c.classList.remove(
                'highlight-self',
                'highlight-sibling',
                'highlight-pre',
                'highlight-co',
                'highlight-post',
                'dimmed',
                'is-pinned'
            );
        });

        const intentoActivo = uidActivo ? ultimoMapaIntentos[uidActivo] : null;
        if (!intentoActivo) {
            actualizarBannerFoco(null);
            if (app.flechas) app.flechas.limpiarFoco();
            return;
        }

        cards.forEach(c => {
            const otroIntento = ultimoMapaIntentos[c.dataset.uid];
            if (!otroIntento) return;

            const relacion = app.logica.clasificarRelacion(intentoActivo, otroIntento);
            if (relacion === 'self') {
                c.classList.add('highlight-self');
                if (esFijado) c.classList.add('is-pinned');
            } else if (relacion === 'sibling') {
                c.classList.add('highlight-sibling');
            } else if (relacion === 'pre') {
                c.classList.add('highlight-pre');
            } else if (relacion === 'co') {
                c.classList.add('highlight-co');
            } else if (relacion === 'post') {
                c.classList.add('highlight-post');
            } else {
                c.classList.add('dimmed');
            }
        });

        actualizarBannerFoco(esFijado ? intentoActivo : null);
        if (app.flechas) app.flechas.establecerFoco(intentoActivo.uid);
    }

    function sincronizarBloqueoScrollBody() {
        const oprModal = document.getElementById('opr-modal');
        const dialogModal = document.getElementById('dialog-modal');
        const hayModalAbierto = Boolean(
            (oprModal && oprModal.style.display === 'flex') ||
            (dialogModal && dialogModal.style.display === 'flex')
        );
        document.body.classList.toggle('modal-open', hayModalAbierto);
    }

    function ajustarPosicionDropdown(dropdown) {
        if (!dropdown) return;
        dropdown.classList.remove('open-upward', 'align-left');
        dropdown.style.transform = '';

        const margen = 10;
        const rect = dropdown.getBoundingClientRect();
        const espacioAbajo = window.innerHeight - rect.top - margen;
        const espacioArriba = rect.top - margen;

        if (rect.bottom > window.innerHeight - margen && espacioArriba > espacioAbajo) {
            dropdown.classList.add('open-upward');
        }

        const rectAjustado = dropdown.getBoundingClientRect();
        let desplazamientoX = 0;
        if (rectAjustado.right > window.innerWidth - margen) {
            desplazamientoX = (window.innerWidth - margen) - rectAjustado.right;
        } else if (rectAjustado.left < margen) {
            const espacioDerecha = (window.innerWidth - margen) - rectAjustado.right;
            desplazamientoX = Math.min(margen - rectAjustado.left, Math.max(0, espacioDerecha));
        }

        if (Math.abs(desplazamientoX) > 0.5) {
            dropdown.style.transform = `translateX(${Math.round(desplazamientoX)}px)`;
        }
    }

    function limpiarHoverRadar() {
        focoFijadoUid = null;
        focoHoverUid = null;
        aplicarEstadoVisualFoco(null, false);
    }

    const tablero = {
        tieneFocoFijado() {
            return Boolean(focoFijadoUid);
        },

        limpiarFoco() {
            limpiarHoverRadar();
        },

        fijarFocoTarjeta(uid) {
            if (!uid || !ultimoMapaIntentos[uid]) {
                limpiarHoverRadar();
                return;
            }
            if (focoFijadoUid === uid) {
                limpiarHoverRadar();
                return;
            }
            focoFijadoUid = uid;
            focoHoverUid = null;
            aplicarEstadoVisualFoco(uid, true);
        },
        cerrarMenus() {
            if (!menuAbiertoPeriodoId && !menuAbiertoTarjetaUid) return;

            document.querySelectorAll('.column.menu-open').forEach(col => {
                col.classList.remove('menu-open');
            });
            document.querySelectorAll('.card.card-menu-open').forEach(card => {
                card.classList.remove('card-menu-open');
            });
            document.querySelectorAll('.col-menu-dropdown:not([hidden]), .card-menu-dropdown:not([hidden])').forEach(menu => {
                menu.hidden = true;
                menu.classList.remove('open-upward', 'align-left');
                menu.style.transform = '';
            });
            document.querySelectorAll('.col-menu-btn[aria-expanded="true"], .card-menu-btn[aria-expanded="true"]').forEach(btn => {
                btn.setAttribute('aria-expanded', 'false');
            });

            menuAbiertoPeriodoId = null;
            menuAbiertoTarjetaUid = null;
        },

        cerrarMenuColumna() {
            this.cerrarMenus();
        },

        tieneMenuAbierto() {
            return Boolean(menuAbiertoPeriodoId || menuAbiertoTarjetaUid);
        },

        alternarMenuColumna(periodoId, column, btn, dropdown) {
            const estabaAbierto = menuAbiertoPeriodoId === periodoId;
            this.cerrarMenus();
            if (estabaAbierto) return;

            limpiarHoverRadar();
            column.classList.add('menu-open');
            dropdown.hidden = false;
            btn.setAttribute('aria-expanded', 'true');
            menuAbiertoPeriodoId = periodoId;
            ajustarPosicionDropdown(dropdown);
        },

        alternarMenuTarjeta(uid, card, column, btn, dropdown) {
            const estabaAbierto = menuAbiertoTarjetaUid === uid;
            this.cerrarMenus();
            if (estabaAbierto) return;

            limpiarHoverRadar();
            column.classList.add('menu-open');
            card.classList.add('card-menu-open');
            dropdown.hidden = false;
            btn.setAttribute('aria-expanded', 'true');
            menuAbiertoTarjetaUid = uid;
            ajustarPosicionDropdown(dropdown);
        },

        abrirModalOPR(uid) {
            this.cerrarMenus();
            this.cerrarEditorNota();
            const intentoActual = app.estado.buscarIntentoResueltoPorUid(uid);
            if (!intentoActual || !intentoActual.isOPRSlot) return;

            app.estado.currentOptToEditUid = uid;
            oprFiltroActivo = 'todos';
            oprBusquedaTexto = '';

            const modal = document.getElementById('opr-modal');
            const subtitleEl = document.getElementById('opr-modal-subtitle');
            const disclaimerEl = document.getElementById('opr-disclaimer');
            const searchInput = document.getElementById('opr-search-input');
            const searchClear = document.getElementById('opr-search-clear');
            const btnClearOpr = document.getElementById('btn-clear-opr');

            if (subtitleEl) {
                const periodoTexto = intentoActual.periodo ? intentoActual.periodo.etiquetaCompleta : '';
                const actualExtra = intentoActual.oprSeleccionado
                    ? ` · Actual: ${intentoActual.sigla}`
                    : ' · Sin definir';
                subtitleEl.textContent = `${intentoActual.cursoBaseId}${periodoTexto ? ' · ' + periodoTexto : ''}${actualExtra}`;
            }

            if (disclaimerEl) {
                const etiquetaSemestre = app.OPR_SEMESTRE_OFERTA
                    ? `<strong>${escaparHtml(app.OPR_SEMESTRE_OFERTA)}</strong>`
                    : 'el próximo semestre';
                disclaimerEl.innerHTML = `<strong>💡 Importante:</strong> La oferta de los Optativos de Profundización (OPR) depende del semestre y de la disponibilidad docente. Los cursos destacados están confirmados para ${etiquetaSemestre}; el resto corresponde al catálogo histórico.`;
            }

            if (searchInput) searchInput.value = '';
            if (searchClear) searchClear.hidden = true;

            if (btnClearOpr) {
                if (intentoActual.oprSeleccionado) {
                    btnClearOpr.hidden = false;
                    btnClearOpr.textContent = `Quitar selección (${intentoActual.sigla}) — Volver a OPR Genérico`;
                } else {
                    btnClearOpr.hidden = true;
                }
            }

            this.renderizarListaOPR();
            modal.style.display = 'flex';
            sincronizarBloqueoScrollBody();
        },

        actualizarFiltroOPR(nuevoFiltro) {
            oprFiltroActivo = nuevoFiltro === 'confirmados' ? 'confirmados' : 'todos';
            this.renderizarListaOPR();
        },

        actualizarBusquedaOPR(texto) {
            oprBusquedaTexto = typeof texto === 'string' ? texto : '';
            const searchClear = document.getElementById('opr-search-clear');
            if (searchClear) {
                searchClear.hidden = oprBusquedaTexto.trim() === '';
            }
            this.renderizarListaOPR();
        },

        manejarSeleccionarOPR(opr, intentoActual, usosEnOtrosEspacios) {
            if (!intentoActual || !opr) return;

            if (intentoActual.oprId === opr.sigla) {
                this.cerrarModalOPR();
                return;
            }

            if (Array.isArray(usosEnOtrosEspacios) && usosEnOtrosEspacios.length > 0) {
                const ubicacionesHtml = usosEnOtrosEspacios
                    .map(uso => `<li><strong>${escaparHtml(describirUsoOPR(uso))}</strong></li>`)
                    .join('');

                const detalleHtml = `
                    <div class="dialog-caution-box" style="margin-bottom:0;">
                        <div><strong>Este OPR ya aparece en tu malla en:</strong></div>
                        <ul class="dialog-inline-list">${ubicacionesHtml}</ul>
                        <div style="margin-top:6px;">Para evitar duplicados accidentales, te recomendamos elegir un OPR distinto (a menos que lo estés planificando intencionalmente).</div>
                    </div>
                `;

                this.mostrarDialogo({
                    titulo: '⚠️ OPR ya seleccionado en otro espacio',
                    mensaje: `"${opr.nombre}" (${opr.sigla}) ya está asignado en otro espacio de tu malla. ¿Deseas elegirlo de todas formas en ${intentoActual.cursoBaseId}?`,
                    detalleHtml,
                    textoConfirmar: 'Sí, elegir de todas formas',
                    textoCancelar: 'Volver a la lista',
                    varianteConfirmar: 'btn-warning',
                    soloAviso: false,
                    onConfirmar: () => {
                        const uidEditado = intentoActual.uid;
                        app.estado.seleccionarOPR(uidEditado, opr.sigla);
                        this.cerrarModalOPR();
                        this.renderizar({ resaltarTarjetaUid: uidEditado });
                    }
                });
                return;
            }

            const uidEditado = intentoActual.uid;
            app.estado.seleccionarOPR(uidEditado, opr.sigla);
            this.cerrarModalOPR();
            this.renderizar({ resaltarTarjetaUid: uidEditado });
        },

        renderizarListaOPR() {
            const listaContainer = document.getElementById('opr-list');
            const btnConfirmed = document.getElementById('opr-filter-confirmed');
            const btnAll = document.getElementById('opr-filter-all');
            const countConfirmedEl = document.getElementById('opr-count-confirmed');
            const countAllEl = document.getElementById('opr-count-all');
            const summaryEl = document.getElementById('opr-results-summary');
            if (!listaContainer) return;

            const intentoActual = app.estado.buscarIntentoResueltoPorUid(app.estado.currentOptToEditUid);
            const catalogo = Array.isArray(app.OPR_CATALOGO) ? app.OPR_CATALOGO : [];
            const totalTodos = catalogo.length;
            const totalConfirmados = catalogo.filter(o => o.confirmadoProximoSemestre).length;

            if (countConfirmedEl) countConfirmedEl.textContent = String(totalConfirmados);
            if (countAllEl) countAllEl.textContent = String(totalTodos);

            if (btnConfirmed) {
                const activo = oprFiltroActivo === 'confirmados';
                btnConfirmed.classList.toggle('is-active', activo);
                btnConfirmed.setAttribute('aria-pressed', activo ? 'true' : 'false');
            }
            if (btnAll) {
                const activo = oprFiltroActivo === 'todos';
                btnAll.classList.toggle('is-active', activo);
                btnAll.setAttribute('aria-pressed', activo ? 'true' : 'false');
            }

            const usosOtrosEspacios = app.estado.obtenerUsosOPRPorSigla(
                intentoActual ? intentoActual.cursoBaseId : null
            );

            const consulta = normalizarTextoBusqueda(oprBusquedaTexto);

            const filtrados = catalogo.filter(opr => {
                if (oprFiltroActivo === 'confirmados' && !opr.confirmadoProximoSemestre) {
                    return false;
                }
                if (!consulta) return true;
                const enNombre = normalizarTextoBusqueda(opr.nombre).includes(consulta);
                const enSigla = normalizarTextoBusqueda(opr.sigla).includes(consulta);
                return enNombre || enSigla;
            });

            // Mostrar siempre primero los OPR confirmados para el próximo semestre
            const confirmados = filtrados.filter(o => o.confirmadoProximoSemestre);
            const historicos = filtrados.filter(o => !o.confirmadoProximoSemestre);
            const ordenados = [...confirmados, ...historicos];

            if (summaryEl) {
                const baseTotal = oprFiltroActivo === 'confirmados' ? totalConfirmados : totalTodos;
                summaryEl.textContent = `Mostrando ${ordenados.length} de ${baseTotal} OPR`;
            }

            listaContainer.innerHTML = '';

            if (ordenados.length === 0) {
                const emptyBox = document.createElement('div');
                emptyBox.className = 'opr-empty-state';

                if (oprFiltroActivo === 'confirmados' && totalConfirmados === 0) {
                    emptyBox.innerHTML = `
                        <div class="opr-empty-title">Aún no hay OPR confirmados para el próximo semestre</div>
                        <div class="opr-empty-desc">Cuando se publique la oferta oficial aparecerán destacados aquí. Mientras tanto puedes explorar todos los OPR históricos.</div>
                    `;
                    const btnVerTodos = document.createElement('button');
                    btnVerTodos.type = 'button';
                    btnVerTodos.className = 'btn btn-primary btn-sm';
                    btnVerTodos.textContent = 'Ver todos los históricos';
                    btnVerTodos.addEventListener('click', () => {
                        this.actualizarFiltroOPR('todos');
                    });
                    emptyBox.appendChild(btnVerTodos);
                } else {
                    emptyBox.innerHTML = `
                        <div class="opr-empty-title">Sin resultados para "${escaparHtml(oprBusquedaTexto.trim())}"</div>
                        <div class="opr-empty-desc">${oprFiltroActivo === 'confirmados'
                            ? 'No hay OPR confirmados que coincidan con tu búsqueda.'
                            : 'Prueba buscando otra palabra del nombre o la sigla del curso.'}</div>
                    `;
                    const actionsDiv = document.createElement('div');
                    actionsDiv.className = 'opr-empty-actions';

                    if (oprBusquedaTexto.trim() !== '') {
                        const btnLimpiar = document.createElement('button');
                        btnLimpiar.type = 'button';
                        btnLimpiar.className = 'btn btn-secondary btn-sm';
                        btnLimpiar.textContent = 'Limpiar búsqueda';
                        btnLimpiar.addEventListener('click', () => {
                            const searchInput = document.getElementById('opr-search-input');
                            if (searchInput) searchInput.value = '';
                            this.actualizarBusquedaOPR('');
                        });
                        actionsDiv.appendChild(btnLimpiar);
                    }

                    if (oprFiltroActivo === 'confirmados') {
                        const btnBuscarTodos = document.createElement('button');
                        btnBuscarTodos.type = 'button';
                        btnBuscarTodos.className = 'btn btn-primary btn-sm';
                        btnBuscarTodos.textContent = 'Buscar en todos los históricos';
                        btnBuscarTodos.addEventListener('click', () => {
                            this.actualizarFiltroOPR('todos');
                        });
                        actionsDiv.appendChild(btnBuscarTodos);
                    }

                    emptyBox.appendChild(actionsDiv);
                }

                listaContainer.appendChild(emptyBox);
                return;
            }

            const etiquetaSemestre = app.OPR_SEMESTRE_OFERTA || 'el próximo semestre';
            const insigniaConfirmado = app.OPR_SEMESTRE_OFERTA
                ? `★ Confirmado · ${app.OPR_SEMESTRE_OFERTA}`
                : '★ Confirmado próximo semestre';

            const crearGrupoHeader = (texto, esConfirmado) => {
                const header = document.createElement('div');
                header.className = esConfirmado
                    ? 'opr-group-header is-confirmed'
                    : 'opr-group-header';
                header.textContent = texto;
                return header;
            };

            const crearItemElemento = opr => {
                const esActual = Boolean(intentoActual && intentoActual.oprId === opr.sigla);
                const usosDuplicados = usosOtrosEspacios[opr.sigla] || [];
                const esDuplicado = usosDuplicados.length > 0;

                const item = document.createElement('button');
                item.type = 'button';
                const clases = ['opr-item'];
                if (opr.confirmadoProximoSemestre) clases.push('is-confirmed');
                if (esActual) clases.push('is-current');
                if (esDuplicado) clases.push('is-duplicate');
                item.className = clases.join(' ');

                const badgesTop = [];
                if (opr.confirmadoProximoSemestre) {
                    badgesTop.push(`<span class="opr-badge-confirmed">${escaparHtml(insigniaConfirmado)}</span>`);
                }
                if (esActual) {
                    badgesTop.push('<span class="opr-badge-current">✓ Seleccionado aquí</span>');
                }

                const preTexto = opr.prerrequisitos.length > 0
                    ? opr.prerrequisitos.join(', ')
                    : 'Ninguno';

                const notaHtml = opr.nota
                    ? `<div class="opr-item-nota">ℹ️ ${escaparHtml(opr.nota)}</div>`
                    : '';

                const dupHtml = esDuplicado
                    ? `<div class="opr-item-duplicate">⚠️ Ya seleccionado en ${escaparHtml(usosDuplicados.map(describirUsoOPR).join(', '))}</div>`
                    : '';

                item.innerHTML = `
                    <div class="opr-item-body">
                        <div class="opr-item-header">
                            <span class="opr-item-title">${escaparHtml(opr.nombre)}</span>
                            ${badgesTop.length > 0 ? `<span class="opr-item-badges">${badgesTop.join('')}</span>` : ''}
                        </div>
                        <div class="opr-item-meta">
                            <span class="opr-sigla-chip">${escaparHtml(opr.sigla)}</span>
                            <span class="opr-meta-sep">•</span>
                            <span>${opr.creditos} créditos</span>
                            <span class="opr-meta-sep">•</span>
                            <span>Prerrequisitos: <strong>${escaparHtml(preTexto)}</strong></span>
                        </div>
                        ${notaHtml}
                        ${dupHtml}
                    </div>
                `;

                item.addEventListener('click', () => {
                    this.manejarSeleccionarOPR(opr, intentoActual, usosDuplicados);
                });

                return item;
            };

            const mostrarSeparadores = oprFiltroActivo === 'todos' && confirmados.length > 0;

            if (mostrarSeparadores) {
                listaContainer.appendChild(
                    crearGrupoHeader(`★ Confirmados para ${etiquetaSemestre} (${confirmados.length})`, true)
                );
                confirmados.forEach(opr => listaContainer.appendChild(crearItemElemento(opr)));

                if (historicos.length > 0) {
                    listaContainer.appendChild(
                        crearGrupoHeader(`Catálogo histórico · Otros semestres (${historicos.length})`, false)
                    );
                    historicos.forEach(opr => listaContainer.appendChild(crearItemElemento(opr)));
                }
            } else {
                ordenados.forEach(opr => listaContainer.appendChild(crearItemElemento(opr)));
            }
        },

        cerrarModalOPR() {
            const modal = document.getElementById('opr-modal');
            if (modal) modal.style.display = 'none';
            app.estado.currentOptToEditUid = null;
            sincronizarBloqueoScrollBody();
        },

        mostrarDialogo({
            titulo,
            mensaje,
            detalleHtml,
            listaErrores,
            textoConfirmar,
            textoCancelar,
            varianteConfirmar,
            soloAviso,
            onConfirmar
        }) {
            this.cerrarMenus();
            this.cerrarEditorNota();
            dialogSeq++;

            const modal = document.getElementById('dialog-modal');
            const titleEl = document.getElementById('dialog-title');
            const msgEl = document.getElementById('dialog-message');
            const detailEl = document.getElementById('dialog-detail');
            const btnCancel = document.getElementById('dialog-btn-cancel');
            const btnConfirm = document.getElementById('dialog-btn-confirm');

            if (!modal) return;

            titleEl.textContent = titulo || 'Confirmar acción';
            msgEl.textContent = mensaje || '';

            detailEl.innerHTML = '';
            detailEl.style.display = 'none';

            if (Array.isArray(listaErrores) && listaErrores.length > 0) {
                const ul = document.createElement('ul');
                ul.className = 'dialog-error-list';
                listaErrores.forEach(err => {
                    const li = document.createElement('li');
                    li.textContent = err;
                    ul.appendChild(li);
                });
                detailEl.appendChild(ul);
                detailEl.style.display = 'block';
            } else if (detalleHtml) {
                detailEl.innerHTML = detalleHtml;
                detailEl.style.display = 'block';
            }

            if (soloAviso) {
                btnCancel.style.display = 'none';
                btnConfirm.textContent = textoConfirmar || 'Entendido';
                btnConfirm.className = 'btn btn-primary';
                accionConfirmarPendiente = null;
            } else {
                btnCancel.style.display = 'inline-block';
                btnCancel.textContent = textoCancelar || 'Cancelar';
                btnConfirm.textContent = textoConfirmar || 'Confirmar';
                btnConfirm.className = `btn ${varianteConfirmar || 'btn-primary'}`;
                accionConfirmarPendiente = typeof onConfirmar === 'function' ? onConfirmar : null;
            }

            modal.style.display = 'flex';
            sincronizarBloqueoScrollBody();
        },

        cerrarDialogo() {
            const modal = document.getElementById('dialog-modal');
            if (modal) modal.style.display = 'none';
            accionConfirmarPendiente = null;
            sincronizarBloqueoScrollBody();
        },

        ejecutarConfirmacionDialogo() {
            const seqActual = dialogSeq;
            const fn = accionConfirmarPendiente;
            const detailEl = document.getElementById('dialog-detail');

            if (fn) {
                const resultado = fn(detailEl);
                if (resultado === false) return;
            }

            if (dialogSeq === seqActual) {
                this.cerrarDialogo();
            }
        },

        mostrarAvisoLimitePeriodos(max) {
            this.mostrarDialogo({
                titulo: 'Límite de periodos alcanzado',
                mensaje: `Ya alcanzaste el máximo de ${max} periodos permitidos en la malla. Elimina un periodo vacío antes de agregar otro.`,
                textoConfirmar: 'Entendido',
                soloAviso: true
            });
        },

        mostrarAvisoLimiteIntentos(max) {
            this.mostrarDialogo({
                titulo: 'Límite de intentos alcanzado',
                mensaje: `Ya alcanzaste el máximo de ${max} registros de ramos permitidos en la malla.`,
                textoConfirmar: 'Entendido',
                soloAviso: true
            });
        },

        mostrarAvisoRetiroUnicoEnUso(intentoObjetivo, intentoExistente) {
            const periodoTexto = intentoExistente.periodo
                ? intentoExistente.periodo.etiquetaCompleta
                : 'otro periodo';
            const intentoExtra = intentoExistente.totalIntentos > 1
                ? ` (${intentoExistente.numeroIntento}° intento)`
                : '';

            const detalleHtml = `
                <div class="dialog-caution-box">
                    <div><strong>Actualmente asignado a:</strong> ${escaparHtml(intentoExistente.nombre)} (${escaparHtml(intentoExistente.sigla)})${escaparHtml(intentoExtra)}</div>
                    <div style="margin-top:4px;"><strong>Periodo:</strong> ${escaparHtml(periodoTexto)}</div>
                </div>
                <div class="dialog-summary-box">
                    <strong>¿Cómo cambiarlo?</strong><br>
                    1. Abre el menú <strong>⋮</strong> en la tarjeta de <strong>${escaparHtml(intentoExistente.sigla)}</strong>.<br>
                    2. Cambia su estado a otro (por ejemplo <em>Pendiente</em>, <em>Reprobado</em> o <em>Retiro temprano</em>).<br>
                    3. Luego podrás marcar <strong>${escaparHtml(intentoObjetivo.sigla)}</strong> como Retiro único.
                </div>
            `;

            this.mostrarDialogo({
                titulo: '⚠️ Retiro único ya utilizado (1/1)',
                mensaje: 'Solo puedes usar 1 Retiro Único en toda la carrera. No es posible marcar un segundo ramo con este estado.',
                detalleHtml,
                textoConfirmar: 'Entendido',
                soloAviso: true
            });
        },

        manejarAlternarAprobado(uid) {
            const res = app.estado.alternarAprobado(uid);
            if (res.ok && !res.sinCambios) {
                this.renderizar();
            }
        },

        manejarCambiarEstado(intento, nuevoEstado) {
            const res = app.estado.cambiarEstadoIntento(intento.uid, nuevoEstado);
            if (!res.ok) {
                if (res.motivo === 'retiro-unico-en-uso' && res.intentoExistente) {
                    this.mostrarAvisoRetiroUnicoEnUso(intento, res.intentoExistente);
                }
                return;
            }
            if (!res.sinCambios) {
                this.renderizar();
            }
        },

        manejarVolverATomar(intento, todosPeriodos) {
            const posteriores = todosPeriodos.filter(p => p.index > intento.periodoIndex);
            const sugerido = app.estado.obtenerPeriodoDestinoRetomaSugerido(intento);
            const periodoSiguienteInmediato = todosPeriodos[intento.periodoIndex + 1] || null;
            const puedeCrearPeriodo = todosPeriodos.length < app.estado.MAX_PERIODOS;
            const ofrecerInsertarTAV = !intento.anual &&
                puedeCrearPeriodo &&
                intento.periodo &&
                intento.periodo.tipo !== 'tav' &&
                (!periodoSiguienteInmediato || periodoSiguienteInmediato.tipo !== 'tav');

            let valorInicial = sugerido ? sugerido.id : null;
            if (!valorInicial) {
                if (ofrecerInsertarTAV) {
                    valorInicial = '__INSERTAR_TAV__';
                } else if (puedeCrearPeriodo) {
                    valorInicial = '__NUEVO_SEMESTRE__';
                }
            }

            if (!valorInicial && posteriores.length === 0) {
                this.mostrarAvisoLimitePeriodos(app.estado.MAX_PERIODOS);
                return;
            }

            const mapaPeriodos = {};
            todosPeriodos.forEach(p => {
                mapaPeriodos[p.id] = p;
            });

            let opcionesHtml = '';
            posteriores.forEach(p => {
                const comp = describirCompatibilidadPeriodo(intento, p);
                const sufijo = comp && !comp.valido ? ` · ⚠️ ${comp.etiquetaCorta}` : '';
                const selected = valorInicial === p.id ? ' selected' : '';
                opcionesHtml += `<option value="${escaparHtml(p.id)}"${selected}>${escaparHtml(p.etiquetaCompleta + sufijo)}</option>`;
            });

            if (ofrecerInsertarTAV) {
                const selected = valorInicial === '__INSERTAR_TAV__' ? ' selected' : '';
                opcionesHtml += `<option value="__INSERTAR_TAV__"${selected}>+ Insertar TAV (Verano) después de ${escaparHtml(intento.periodo.titulo)}</option>`;
            }

            if (puedeCrearPeriodo) {
                const selected = valorInicial === '__NUEVO_SEMESTRE__' ? ' selected' : '';
                opcionesHtml += `<option value="__NUEVO_SEMESTRE__"${selected}>+ Crear un nuevo semestre al final</option>`;
            }

            const proximoNumeroIntento = intento.totalIntentos + 1;
            const detalleHtml = `
                <div class="dialog-summary-box" style="margin-bottom:12px;">
                    <div><strong>Ramo:</strong> ${escaparHtml(intento.nombre)} (${escaparHtml(intento.sigla)})</div>
                    <div><strong>Intento anterior:</strong> ${escaparHtml(intento.periodo ? intento.periodo.etiquetaCompleta : '')}</div>
                    <div><strong>Se creará:</strong> una nueva tarjeta (${proximoNumeroIntento}° intento) sin borrar el historial anterior.</div>
                </div>
                <div class="dialog-select-wrapper">
                    <label for="dialog-retake-periodo" class="dialog-field-label">¿En qué periodo posterior volverás a tomarlo?</label>
                    <select id="dialog-retake-periodo" class="dialog-select">
                        ${opcionesHtml}
                    </select>
                </div>
                <div id="dialog-compat-warning" class="dialog-caution-box" style="display:none; margin-top:10px; margin-bottom:0;"></div>
            `;

            this.mostrarDialogo({
                titulo: `↻ Volver a tomar ${intento.sigla}`,
                mensaje: 'Elige un semestre o TAV posterior para agregar un nuevo intento de este ramo.',
                detalleHtml,
                textoConfirmar: 'Agregar nuevo intento',
                textoCancelar: 'Cancelar',
                varianteConfirmar: 'btn-primary',
                soloAviso: false,
                onConfirmar: detailEl => {
                    const selectEl = detailEl.querySelector('#dialog-retake-periodo');
                    const valor = selectEl ? selectEl.value : '';
                    if (!valor) return false;

                    let res;
                    if (valor === '__INSERTAR_TAV__') {
                        res = app.estado.crearNuevoIntento(intento.uid, { insertarTAVDespuesOrigen: true });
                    } else if (valor === '__NUEVO_SEMESTRE__') {
                        res = app.estado.crearNuevoIntento(intento.uid, { crearNuevoSemestre: true });
                    } else {
                        res = app.estado.crearNuevoIntento(intento.uid, { periodoDestinoId: valor });
                    }

                    if (!res.ok) {
                        if (res.motivo === 'limite-periodos') {
                            this.mostrarAvisoLimitePeriodos(res.max);
                        } else if (res.motivo === 'limite-intentos') {
                            this.mostrarAvisoLimiteIntentos(res.max);
                        }
                        return;
                    }

                    this.renderizar({ resaltarTarjetaUid: res.uid });
                }
            });

            this.vincularAdvertenciaCompatibilidad('dialog-retake-periodo', 'dialog-compat-warning', intento, mapaPeriodos);
        },

        manejarMoverIntentoModal(intento, todosPeriodos) {
            const otros = todosPeriodos.filter(p => p.id !== intento.periodoId);
            const puedeCrearPeriodo = todosPeriodos.length < app.estado.MAX_PERIODOS;

            if (otros.length === 0 && !puedeCrearPeriodo) {
                this.mostrarDialogo({
                    titulo: 'No hay otro periodo disponible',
                    mensaje: 'Agrega otro semestre antes de mover este ramo.',
                    textoConfirmar: 'Entendido',
                    soloAviso: true
                });
                return;
            }

            const sugerido = app.estado.obtenerPeriodoDestinoMovimientoSugerido(intento);
            const valorInicial = sugerido ? sugerido.id : '__NUEVO_SEMESTRE__';

            const mapaPeriodos = {};
            todosPeriodos.forEach(p => {
                mapaPeriodos[p.id] = p;
            });

            let opcionesHtml = '';
            otros.forEach(p => {
                const comp = describirCompatibilidadPeriodo(intento, p);
                const sufijo = comp && !comp.valido ? ` · ⚠️ ${comp.etiquetaCorta}` : '';
                const selected = valorInicial === p.id ? ' selected' : '';
                opcionesHtml += `<option value="${escaparHtml(p.id)}"${selected}>${escaparHtml(p.etiquetaCompleta + sufijo)}</option>`;
            });

            if (puedeCrearPeriodo) {
                const selected = valorInicial === '__NUEVO_SEMESTRE__' ? ' selected' : '';
                opcionesHtml += `<option value="__NUEVO_SEMESTRE__"${selected}>+ Crear un nuevo semestre al final</option>`;
            }

            const detalleHtml = `
                <div class="dialog-summary-box" style="margin-bottom:12px;">
                    <div><strong>Ramo:</strong> ${escaparHtml(intento.nombre)} (${escaparHtml(intento.sigla)})</div>
                    <div><strong>Ubicación actual:</strong> ${escaparHtml(intento.periodo ? intento.periodo.etiquetaCompleta : '')}</div>
                </div>
                <div class="dialog-select-wrapper">
                    <label for="dialog-move-periodo" class="dialog-field-label">Mover al periodo:</label>
                    <select id="dialog-move-periodo" class="dialog-select">
                        ${opcionesHtml}
                    </select>
                </div>
                <div id="dialog-compat-warning" class="dialog-caution-box" style="display:none; margin-top:10px; margin-bottom:0;"></div>
            `;

            this.mostrarDialogo({
                titulo: `⇄ Mover ${intento.sigla}`,
                mensaje: 'Selecciona el semestre o TAV al que deseas mover esta tarjeta.',
                detalleHtml,
                textoConfirmar: 'Mover ramo',
                textoCancelar: 'Cancelar',
                varianteConfirmar: 'btn-primary',
                soloAviso: false,
                onConfirmar: detailEl => {
                    const selectEl = detailEl.querySelector('#dialog-move-periodo');
                    const valor = selectEl ? selectEl.value : '';
                    if (!valor) return false;

                    if (valor === '__NUEVO_SEMESTRE__') {
                        const res = app.estado.moverIntentoANuevoSemestre(intento.uid);
                        if (!res.ok) {
                            if (res.motivo === 'limite') {
                                this.mostrarAvisoLimitePeriodos(res.max);
                            }
                            return;
                        }
                        this.renderizar({ resaltarTarjetaUid: intento.uid });
                    } else {
                        if (app.estado.moverIntento(intento.uid, valor, null)) {
                            this.renderizar({ resaltarTarjetaUid: intento.uid });
                        }
                    }
                }
            });

            this.vincularAdvertenciaCompatibilidad('dialog-move-periodo', 'dialog-compat-warning', intento, mapaPeriodos);
        },

        vincularAdvertenciaCompatibilidad(selectId, warningId, intento, mapaPeriodos) {
            const selectEl = document.getElementById(selectId);
            const warningEl = document.getElementById(warningId);
            if (!selectEl || !warningEl) return;

            const actualizar = () => {
                const val = selectEl.value;
                const periodo = mapaPeriodos[val] || null;
                const comp = describirCompatibilidadPeriodo(intento, periodo);
                if (comp && !comp.valido) {
                    warningEl.textContent = `⚠️ ${comp.advertencia}`;
                    warningEl.style.display = 'block';
                } else {
                    warningEl.textContent = '';
                    warningEl.style.display = 'none';
                }
            };

            selectEl.addEventListener('change', actualizar);
            actualizar();
        },

        manejarEliminarIntento(intento) {
            if (intento.totalIntentos <= 1) {
                this.mostrarDialogo({
                    titulo: 'No se puede eliminar este ramo',
                    mensaje: `${intento.nombre} (${intento.sigla}) es el único registro de este ramo obligatorio en tu malla. Solo puedes eliminar intentos duplicados.`,
                    textoConfirmar: 'Entendido',
                    soloAviso: true
                });
                return;
            }

            const detalleHtml = `
                <div class="dialog-summary-box">
                    <div><strong>Ramo:</strong> ${escaparHtml(intento.nombre)} (${escaparHtml(intento.sigla)})</div>
                    <div><strong>Intento a eliminar:</strong> ${intento.numeroIntento}° intento en ${escaparHtml(intento.periodo ? intento.periodo.etiquetaCompleta : '')}</div>
                    <div><strong>Se conservarán:</strong> los otros ${intento.totalIntentos - 1} ${intento.totalIntentos - 1 === 1 ? 'intento' : 'intentos'} de este ramo.</div>
                </div>
            `;

            this.mostrarDialogo({
                titulo: `🗑️ Eliminar intento de ${intento.sigla}`,
                mensaje: '¿Seguro que deseas eliminar este intento duplicado?',
                detalleHtml,
                textoConfirmar: 'Sí, eliminar intento',
                textoCancelar: 'Cancelar',
                varianteConfirmar: 'btn-danger',
                soloAviso: false,
                onConfirmar: () => {
                    const res = app.estado.eliminarIntento(intento.uid);
                    if (res.ok) {
                        this.renderizar();
                    }
                }
            });
        },

        manejarInsertarTAVDespues(periodoId) {
            const res = app.estado.insertarTAVDespues(periodoId);
            if (!res.ok) {
                if (res.motivo === 'limite') {
                    this.mostrarAvisoLimitePeriodos(res.max);
                }
                return;
            }
            this.renderizar({ resaltarPeriodoId: res.periodoId });
        },

        manejarCambiarTipoPeriodo(periodoId, nuevoTipo) {
            const res = app.estado.cambiarTipoPeriodo(periodoId, nuevoTipo);
            if (res.ok && !res.sinCambios) {
                this.renderizar({ resaltarPeriodoId: periodoId });
            } else {
                this.cerrarMenus();
            }
        },

        manejarAlternarCongelado(periodo, intentosPeriodo, todosPeriodos) {
            if (periodo.congelado) {
                app.estado.establecerCongelado(periodo.id, false);
                this.renderizar({ resaltarPeriodoId: periodo.id });
                return;
            }

            if (intentosPeriodo.length === 0) {
                app.estado.establecerCongelado(periodo.id, true);
                this.renderizar({ resaltarPeriodoId: periodo.id });
                return;
            }

            const cantidad = intentosPeriodo.length;
            const sugerido = app.estado.obtenerPeriodoDestinoSugerido(periodo.id);
            const hayDestinoDisponible = todosPeriodos.length > 1 || todosPeriodos.length < app.estado.MAX_PERIODOS;
            const opcionesDestino = construirOpcionesDestinoHtml(
                todosPeriodos,
                periodo.id,
                sugerido ? sugerido.id : null,
                true
            );

            const detalleHtml = `
                <div class="dialog-caution-box">
                    <strong>Ramos en ${escaparHtml(periodo.titulo)} (${cantidad}):</strong>
                    ${construirListaRamosChips(intentosPeriodo)}
                </div>
                <div class="dialog-options-group">
                    ${hayDestinoDisponible ? `
                        <label class="dialog-radio-option">
                            <input type="radio" name="freeze-mode" value="mover" checked>
                            <span>
                                <strong>Mover estos ramos a otro periodo y congelar</strong>
                                <span class="dialog-radio-help">Recomendado para dejar el periodo en pausa sin alertas.</span>
                            </span>
                        </label>
                        <div class="dialog-select-wrapper" id="freeze-select-wrapper">
                            <label for="dialog-destino-periodo" class="dialog-field-label">Periodo de destino:</label>
                            <select id="dialog-destino-periodo" class="dialog-select">
                                ${opcionesDestino}
                            </select>
                        </div>
                    ` : ''}
                    <label class="dialog-radio-option">
                        <input type="radio" name="freeze-mode" value="mantener"${hayDestinoDisponible ? '' : ' checked'}>
                        <span>
                            <strong>Congelar manteniendo los ramos aquí por ahora</strong>
                            <span class="dialog-radio-help">Los ramos quedarán marcados con advertencia hasta que los muevas o reactives el semestre.</span>
                        </span>
                    </label>
                </div>
            `;

            this.mostrarDialogo({
                titulo: `❄️ Congelar ${periodo.titulo}`,
                mensaje: `${periodo.titulo} tiene ${cantidad} ${cantidad === 1 ? 'ramo asignado' : 'ramos asignados'}. En un semestre congelado normalmente no se cursan ramos.`,
                detalleHtml,
                textoConfirmar: 'Congelar semestre',
                textoCancelar: 'Cancelar',
                varianteConfirmar: 'btn-primary',
                soloAviso: false,
                onConfirmar: detailEl => {
                    const modoInput = detailEl.querySelector('input[name="freeze-mode"]:checked');
                    const modo = modoInput ? modoInput.value : 'mantener';

                    if (modo === 'mover') {
                        const selectEl = detailEl.querySelector('#dialog-destino-periodo');
                        const valorDestino = selectEl ? selectEl.value : '';
                        if (valorDestino === '__NUEVO_SEMESTRE__') {
                            const res = app.estado.establecerCongelado(periodo.id, true, { crearNuevoSemestre: true });
                            if (!res.ok && res.motivo === 'limite') {
                                this.mostrarAvisoLimitePeriodos(res.max);
                                return;
                            }
                        } else if (valorDestino) {
                            app.estado.establecerCongelado(periodo.id, true, { destinoPeriodoId: valorDestino });
                        }
                    } else {
                        app.estado.establecerCongelado(periodo.id, true);
                    }

                    this.renderizar({ resaltarPeriodoId: periodo.id });
                }
            });

            const detailEl = document.getElementById('dialog-detail');
            if (detailEl) {
                const selectEl = detailEl.querySelector('#dialog-destino-periodo');
                const selectWrapper = detailEl.querySelector('#freeze-select-wrapper');
                detailEl.querySelectorAll('input[name="freeze-mode"]').forEach(radio => {
                    radio.addEventListener('change', () => {
                        const moverActivo = radio.value === 'mover' && radio.checked;
                        if (selectEl) selectEl.disabled = !moverActivo;
                        if (selectWrapper) selectWrapper.classList.toggle('is-disabled', !moverActivo);
                    });
                });
            }
        },

        manejarEliminarPeriodo(periodo, intentosPeriodo, todosPeriodos) {
            if (todosPeriodos.length <= 1) {
                this.mostrarDialogo({
                    titulo: 'No se puede eliminar este periodo',
                    mensaje: 'La malla debe conservar al menos un periodo académico.',
                    textoConfirmar: 'Entendido',
                    soloAviso: true
                });
                return;
            }

            if (intentosPeriodo.length === 0) {
                this.mostrarDialogo({
                    titulo: `🗑️ Eliminar ${periodo.titulo}`,
                    mensaje: `¿Seguro que deseas eliminar "${periodo.etiquetaCompleta}"? Este periodo está vacío.`,
                    textoConfirmar: 'Sí, eliminar',
                    textoCancelar: 'Cancelar',
                    varianteConfirmar: 'btn-danger',
                    soloAviso: false,
                    onConfirmar: () => {
                        app.estado.eliminarPeriodo(periodo.id);
                        this.renderizar();
                    }
                });
                return;
            }

            const cantidad = intentosPeriodo.length;
            const sugerido = app.estado.obtenerPeriodoDestinoSugerido(periodo.id);
            const opcionesDestino = construirOpcionesDestinoHtml(
                todosPeriodos,
                periodo.id,
                sugerido ? sugerido.id : null,
                false
            );

            const detalleHtml = `
                <div class="dialog-warning-box">
                    <strong>No se perderá ningún ramo obligatorio:</strong> los ${cantidad} ${cantidad === 1 ? 'ramo' : 'ramos'} de este periodo se moverán automáticamente al periodo que selecciones.
                    ${construirListaRamosChips(intentosPeriodo)}
                </div>
                <div class="dialog-select-wrapper">
                    <label for="dialog-destino-periodo" class="dialog-field-label">Mover los ramos a:</label>
                    <select id="dialog-destino-periodo" class="dialog-select">
                        ${opcionesDestino}
                    </select>
                </div>
            `;

            this.mostrarDialogo({
                titulo: `⚠️ Eliminar ${periodo.titulo}`,
                mensaje: `${periodo.titulo} tiene ${cantidad} ${cantidad === 1 ? 'ramo adentro' : 'ramos adentro'}. Elige a qué periodo moverlos o cancela para conservar esta columna.`,
                detalleHtml,
                textoConfirmar: 'Mover ramos y eliminar',
                textoCancelar: 'Cancelar',
                varianteConfirmar: 'btn-danger',
                soloAviso: false,
                onConfirmar: detailEl => {
                    const selectEl = detailEl.querySelector('#dialog-destino-periodo');
                    const destinoId = selectEl ? selectEl.value : null;
                    if (!destinoId) return false;

                    const res = app.estado.eliminarPeriodo(periodo.id, destinoId);
                    if (res.ok) {
                        this.renderizar({ resaltarPeriodoId: destinoId });
                    }
                }
            });
        },

        crearMenuColumna(periodo, intentosPeriodo, todosPeriodos, column) {
            const wrapper = document.createElement('div');
            wrapper.className = 'col-menu-wrapper';

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'col-menu-btn';
            btn.setAttribute('aria-haspopup', 'menu');
            btn.setAttribute('aria-expanded', 'false');
            btn.setAttribute('aria-label', `Opciones de ${periodo.titulo}`);
            btn.title = 'Opciones del periodo';
            btn.textContent = '⋮';

            const dropdown = document.createElement('div');
            dropdown.className = 'col-menu-dropdown';
            dropdown.setAttribute('role', 'menu');
            dropdown.hidden = true;

            const crearSeccionLabel = texto => {
                const div = document.createElement('div');
                div.className = 'col-menu-section';
                div.textContent = texto;
                return div;
            };

            const crearDivider = () => {
                const hr = document.createElement('div');
                hr.className = 'col-menu-divider';
                hr.setAttribute('role', 'separator');
                return hr;
            };

            const crearItem = ({ icono, texto, activo, peligro, deshabilitado, tituloTooltip, onClick }) => {
                const itemBtn = document.createElement('button');
                itemBtn.type = 'button';
                itemBtn.className = 'col-menu-item';
                itemBtn.setAttribute('role', 'menuitem');
                if (activo) itemBtn.classList.add('is-active');
                if (peligro) itemBtn.classList.add('is-danger');
                if (deshabilitado) itemBtn.disabled = true;
                if (tituloTooltip) itemBtn.title = tituloTooltip;

                itemBtn.innerHTML = `
                    <span class="col-menu-item-icon" aria-hidden="true">${icono}</span>
                    <span class="col-menu-item-label">${escaparHtml(texto)}</span>
                    ${activo ? '<span class="col-menu-item-check" aria-hidden="true">✓</span>' : ''}
                `;

                if (!deshabilitado) {
                    itemBtn.addEventListener('click', e => {
                        e.stopPropagation();
                        this.cerrarMenus();
                        onClick();
                    });
                }

                return itemBtn;
            };

            dropdown.appendChild(crearSeccionLabel('Tipo de periodo'));

            dropdown.appendChild(crearItem({
                icono: '🍂',
                texto: '1° Semestre (Otoño)',
                activo: periodo.tipo === 'otono' && !periodo.congelado,
                onClick: () => this.manejarCambiarTipoPeriodo(periodo.id, 'otono')
            }));

            dropdown.appendChild(crearItem({
                icono: '🌱',
                texto: '2° Semestre (Primavera)',
                activo: periodo.tipo === 'primavera' && !periodo.congelado,
                onClick: () => this.manejarCambiarTipoPeriodo(periodo.id, 'primavera')
            }));

            dropdown.appendChild(crearItem({
                icono: '☀️',
                texto: 'TAV (Verano)',
                activo: periodo.tipo === 'tav' && !periodo.congelado,
                onClick: () => this.manejarCambiarTipoPeriodo(periodo.id, 'tav')
            }));

            dropdown.appendChild(crearDivider());

            dropdown.appendChild(crearItem({
                icono: '➕',
                texto: 'Insertar TAV después',
                onClick: () => this.manejarInsertarTAVDespues(periodo.id)
            }));

            dropdown.appendChild(crearItem({
                icono: periodo.congelado ? '▶️' : '❄️',
                texto: periodo.congelado ? 'Desmarcar Congelado' : 'Marcar como Congelado',
                activo: periodo.congelado,
                onClick: () => this.manejarAlternarCongelado(periodo, intentosPeriodo, todosPeriodos)
            }));

            dropdown.appendChild(crearDivider());

            const esUnicoPeriodo = todosPeriodos.length <= 1;
            dropdown.appendChild(crearItem({
                icono: '🗑️',
                texto: 'Eliminar semestre',
                peligro: true,
                deshabilitado: esUnicoPeriodo,
                tituloTooltip: esUnicoPeriodo ? 'Debe existir al menos un periodo en la malla' : '',
                onClick: () => this.manejarEliminarPeriodo(periodo, intentosPeriodo, todosPeriodos)
            }));

            btn.addEventListener('click', e => {
                e.stopPropagation();
                this.alternarMenuColumna(periodo.id, column, btn, dropdown);
            });

            dropdown.addEventListener('click', e => {
                e.stopPropagation();
            });

            wrapper.appendChild(btn);
            wrapper.appendChild(dropdown);
            return wrapper;
        },

        crearMenuTarjeta(intento, todosPeriodos, card, column, retiroUnicoEnOtro) {
            const wrapper = document.createElement('div');
            wrapper.className = 'card-menu-wrapper';

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'card-action-btn card-menu-btn';
            btn.draggable = false;
            btn.setAttribute('aria-haspopup', 'menu');
            btn.setAttribute('aria-expanded', 'false');
            btn.setAttribute('aria-label', `Más opciones de ${intento.nombre}`);
            btn.title = 'Opciones del ramo';
            btn.textContent = '⋮';

            const dropdown = document.createElement('div');
            dropdown.className = 'card-menu-dropdown';
            dropdown.setAttribute('role', 'menu');
            dropdown.hidden = true;

            const crearSeccionLabel = texto => {
                const div = document.createElement('div');
                div.className = 'col-menu-section';
                div.textContent = texto;
                return div;
            };

            const crearDivider = () => {
                const hr = document.createElement('div');
                hr.className = 'col-menu-divider';
                hr.setAttribute('role', 'separator');
                return hr;
            };

            const crearItem = ({ icono, texto, activo, peligro, deshabilitado, tituloTooltip, etiquetaDerecha, claseEstado, onClick }) => {
                const itemBtn = document.createElement('button');
                itemBtn.type = 'button';
                itemBtn.className = 'col-menu-item';
                itemBtn.setAttribute('role', 'menuitem');
                if (activo) itemBtn.classList.add('is-active');
                if (peligro) itemBtn.classList.add('is-danger');
                if (deshabilitado) itemBtn.disabled = true;
                if (tituloTooltip) itemBtn.title = tituloTooltip;
                if (claseEstado) itemBtn.classList.add(claseEstado);

                const extraDerecha = activo
                    ? '<span class="col-menu-item-check" aria-hidden="true">✓</span>'
                    : (etiquetaDerecha ? `<span class="menu-item-hint">${escaparHtml(etiquetaDerecha)}</span>` : '');

                itemBtn.innerHTML = `
                    <span class="col-menu-item-icon" aria-hidden="true">${icono}</span>
                    <span class="col-menu-item-label">${escaparHtml(texto)}</span>
                    ${extraDerecha}
                `;

                if (!deshabilitado) {
                    itemBtn.addEventListener('click', e => {
                        e.stopPropagation();
                        this.cerrarMenus();
                        onClick();
                    });
                }

                return itemBtn;
            };

            dropdown.appendChild(crearSeccionLabel('Estado del ramo'));

            ESTADOS_CONFIG.forEach(cfg => {
                const esActivo = intento.estado === cfg.valor;
                const mostrarEnUso = cfg.valor === 'retiro_unico' && !esActivo && Boolean(retiroUnicoEnOtro);
                dropdown.appendChild(crearItem({
                    icono: cfg.icono,
                    texto: cfg.etiqueta,
                    activo: esActivo,
                    etiquetaDerecha: mostrarEnUso ? `Usado (${retiroUnicoEnOtro.sigla})` : '',
                    claseEstado: `menu-state-${cfg.valor.replace('_', '-')}`,
                    onClick: () => this.manejarCambiarEstado(intento, cfg.valor)
                }));
            });

            dropdown.appendChild(crearDivider());
            dropdown.appendChild(crearSeccionLabel('Acciones'));

            const puedeTenerNota = app.estado.esEstadoConNota(intento.estado);
            if (puedeTenerNota) {
                dropdown.appendChild(crearItem({
                    icono: '📝',
                    texto: intento.nota !== null
                        ? `Editar nota (${formatearNota(intento.nota)})`
                        : 'Ingresar nota final',
                    claseEstado: 'menu-action-grade',
                    onClick: () => this.abrirEditorNota(intento.uid)
                }));
            } else {
                dropdown.appendChild(crearItem({
                    icono: '📝',
                    texto: 'Nota deshabilitada (Retiro)',
                    deshabilitado: true,
                    tituloTooltip: 'Los ramos con retiro no llevan nota ni cuentan para el PPA',
                    claseEstado: 'menu-action-grade'
                }));
            }

            if (intento.isOPRSlot) {
                dropdown.appendChild(crearItem({
                    icono: '📚',
                    texto: intento.oprSeleccionado ? 'Cambiar OPR...' : 'Elegir OPR...',
                    onClick: () => this.abrirModalOPR(intento.uid)
                }));
            }

            if (
                intento.estado === 'reprobado' ||
                intento.estado === 'retiro_temprano' ||
                intento.estado === 'retiro_unico'
            ) {
                dropdown.appendChild(crearItem({
                    icono: '↻',
                    texto: 'Volver a tomar este ramo...',
                    onClick: () => this.manejarVolverATomar(intento, todosPeriodos)
                }));
            }

            dropdown.appendChild(crearItem({
                icono: '⇄',
                texto: 'Mover a otro semestre...',
                onClick: () => this.manejarMoverIntentoModal(intento, todosPeriodos)
            }));

            if (intento.totalIntentos > 1) {
                dropdown.appendChild(crearDivider());
                dropdown.appendChild(crearItem({
                    icono: '🗑️',
                    texto: 'Eliminar este intento',
                    peligro: true,
                    onClick: () => this.manejarEliminarIntento(intento)
                }));
            }

            btn.addEventListener('click', e => {
                e.stopPropagation();
                this.alternarMenuTarjeta(intento.uid, card, column, btn, dropdown);
            });

            dropdown.addEventListener('click', e => {
                e.stopPropagation();
            });

            wrapper.appendChild(btn);
            wrapper.appendChild(dropdown);
            return wrapper;
        },

        resaltarColumna(periodoId) {
            if (!periodoId) return;
            const col = document.querySelector(`.column[data-periodo-id="${periodoId}"]`);
            if (!col) return;

            col.classList.add('column-highlight');
            col.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
            setTimeout(() => {
                col.classList.remove('column-highlight');
            }, 1400);
        },

        resaltarTarjeta(uid) {
            if (!uid) return;
            const card = document.querySelector(`.card[data-uid="${uid}"]`);
            if (!card) return;

            card.classList.add('card-highlight');
            card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
            setTimeout(() => {
                card.classList.remove('card-highlight');
            }, 1500);
        },

        tieneEditorNotaAbierto() {
            return Boolean(editorNotaActivo);
        },

        cerrarEditorNota() {
            if (!editorNotaActivo) return;
            const { card, form } = editorNotaActivo;
            editorNotaActivo = null;

            if (form && form.parentNode) {
                form.parentNode.removeChild(form);
            }
            if (card) {
                card.draggable = true;
                card.classList.remove('editing-grade');
                card.querySelectorAll('.grade-trigger-btn.is-editing-hidden').forEach(btn => {
                    btn.classList.remove('is-editing-hidden');
                });
            }
            if (app.flechas) {
                app.flechas.programarRedibujo();
            }
        },

        renderizarResumenAcademico(intentosResueltos) {
            const lista = intentosResueltos || app.estado.obtenerIntentosResueltos();
            const resumen = app.logica.calcularResumenAcademico(lista);

            const ppaValueEl = document.getElementById('summary-ppa-value');
            const ppaDetailEl = document.getElementById('summary-ppa-detail');
            const progressPctEl = document.getElementById('summary-progress-pct');
            const progressCreditsEl = document.getElementById('summary-progress-credits');
            const progressBarEl = document.getElementById('summary-progress-bar');
            const progressFillEl = document.getElementById('summary-progress-fill');
            const progressDetailEl = document.getElementById('summary-progress-detail');
            const retiroCardEl = document.getElementById('summary-card-retiro');
            const retiroBadgeEl = document.getElementById('summary-retiro-badge');
            const retiroValueEl = document.getElementById('summary-retiro-value');
            const retiroDetailEl = document.getElementById('summary-retiro-detail');

            if (ppaValueEl) {
                ppaValueEl.textContent = resumen.ppaFormateado;
                ppaValueEl.className = 'summary-value';
                if (resumen.ppa === null) {
                    ppaValueEl.classList.add('ppa-empty');
                } else if (resumen.ppa >= 5.0) {
                    ppaValueEl.classList.add('ppa-high');
                } else if (resumen.ppa >= 4.0) {
                    ppaValueEl.classList.add('ppa-mid');
                } else {
                    ppaValueEl.classList.add('ppa-low');
                }
            }

            if (ppaDetailEl) {
                if (resumen.ppa !== null) {
                    const usaIntentos = resumen.intentosEnPpa > resumen.cursosUnicosEnPpa;
                    const etiquetaCantidad = usaIntentos
                        ? `${resumen.intentosEnPpa} intentos`
                        : `${resumen.intentosEnPpa} ${resumen.intentosEnPpa === 1 ? 'ramo' : 'ramos'}`;
                    const extraReprobados = resumen.reprobadosEnPpa > 0
                        ? ` · incl. ${resumen.reprobadosEnPpa} ${resumen.reprobadosEnPpa === 1 ? 'reprobado' : 'reprobados'}`
                        : '';
                    ppaDetailEl.textContent = `${etiquetaCantidad} · ${resumen.creditosPpa} cr. ponderados${extraReprobados}`;
                } else if (resumen.notasSinCreditos > 0) {
                    ppaDetailEl.textContent = 'Solo hay notas en ramos de 0 cr. (no ponderan en el PPA)';
                } else {
                    ppaDetailEl.textContent = 'Ingresa notas (1,0 a 7,0) para calcularlo';
                }
            }

            if (progressPctEl) {
                progressPctEl.textContent = `${resumen.porcentajeAvance}%`;
            }
            if (progressCreditsEl) {
                progressCreditsEl.innerHTML = `${resumen.creditosAprobados} <span class="summary-value-sub">/ ${resumen.creditosTotales} cr.</span>`;
            }
            if (progressBarEl) {
                progressBarEl.setAttribute('aria-valuenow', String(resumen.porcentajeAvance));
            }
            if (progressFillEl) {
                progressFillEl.style.width = `${resumen.porcentajeAvance}%`;
            }
            if (progressDetailEl) {
                if (resumen.ramosTotales > 0 && resumen.ramosAprobados >= resumen.ramosTotales) {
                    progressDetailEl.textContent = `🎉 ¡Malla completa! ${resumen.ramosAprobados} de ${resumen.ramosTotales} ramos aprobados`;
                } else {
                    progressDetailEl.textContent = `${resumen.ramosAprobados} de ${resumen.ramosTotales} ramos aprobados`;
                }
            }

            if (retiroCardEl) {
                retiroCardEl.classList.toggle('is-used', resumen.retiroUnicoUsado);
            }
            if (retiroBadgeEl) {
                retiroBadgeEl.textContent = resumen.retiroUnicoUsado ? 'Usado' : 'Disponible';
                retiroBadgeEl.className = resumen.retiroUnicoUsado
                    ? 'summary-badge summary-badge-used'
                    : 'summary-badge summary-badge-available';
            }
            if (retiroValueEl) {
                retiroValueEl.innerHTML = resumen.retiroUnicoUsado
                    ? '1 <span class="summary-value-sub">/ 1</span>'
                    : '0 <span class="summary-value-sub">/ 1</span>';
            }
            if (retiroDetailEl) {
                retiroDetailEl.innerHTML = '';
                if (resumen.retiroUnicoUsado && resumen.retiroUnicoIntento) {
                    const retiro = resumen.retiroUnicoIntento;
                    const periodoTexto = retiro.periodo ? retiro.periodo.titulo : '';
                    const btnIr = document.createElement('button');
                    btnIr.type = 'button';
                    btnIr.className = 'summary-retiro-link';
                    btnIr.textContent = periodoTexto
                        ? `Usado en ${retiro.sigla} (${periodoTexto})`
                        : `Usado en ${retiro.sigla}`;
                    btnIr.title = `Ubicar ${retiro.nombre} en la malla`;
                    btnIr.addEventListener('click', () => {
                        this.resaltarTarjeta(retiro.uid);
                    });
                    const notaPpa = document.createElement('span');
                    notaPpa.textContent = ' · Sin PPA';
                    retiroDetailEl.appendChild(btnIr);
                    retiroDetailEl.appendChild(notaPpa);
                } else {
                    retiroDetailEl.textContent = 'Máx. 1 en la carrera · No cuenta al PPA';
                }
            }
        },

        vincularTriggersNota(container, uid) {
            if (!container) return;
            container.querySelectorAll('.grade-trigger-btn').forEach(btn => {
                btn.draggable = false;
                btn.addEventListener('click', e => {
                    e.stopPropagation();
                    this.abrirEditorNota(uid);
                });
            });
        },

        actualizarVistaNotaEnTarjeta(card, uid) {
            if (!card) return;
            const intento = app.estado.buscarIntentoResueltoPorUid(uid);
            if (!intento) return;

            const oldStatus = card.querySelector('.card-status-row');
            const badgesRow = card.querySelector('.card-badges');
            const estadoHtml = this.construirEstadoHtml(intento);

            if (oldStatus) {
                if (estadoHtml) {
                    const tmp = document.createElement('div');
                    tmp.innerHTML = estadoHtml;
                    const nuevaFila = tmp.firstElementChild;
                    oldStatus.replaceWith(nuevaFila);
                    this.vincularTriggersNota(nuevaFila, uid);
                } else {
                    oldStatus.remove();
                }
            } else if (estadoHtml) {
                const tmp = document.createElement('div');
                tmp.innerHTML = estadoHtml;
                const nuevaFila = tmp.firstElementChild;
                if (badgesRow) {
                    card.insertBefore(nuevaFila, badgesRow);
                } else {
                    card.appendChild(nuevaFila);
                }
                this.vincularTriggersNota(nuevaFila, uid);
            }

            if (badgesRow) {
                const existenteSubtle = badgesRow.querySelector('.grade-add-subtle');
                const debeMostrarSubtle = intento.estado === 'pendiente' && intento.nota === null;
                if (debeMostrarSubtle && !existenteSubtle) {
                    const btnSubtle = document.createElement('button');
                    btnSubtle.type = 'button';
                    btnSubtle.draggable = false;
                    btnSubtle.className = 'grade-add-btn grade-add-subtle grade-trigger-btn';
                    btnSubtle.dataset.uid = intento.uid;
                    btnSubtle.title = 'Ingresar nota final (1,0 a 7,0)';
                    btnSubtle.textContent = '+ Nota';
                    btnSubtle.addEventListener('click', e => {
                        e.stopPropagation();
                        this.abrirEditorNota(intento.uid);
                    });
                    badgesRow.appendChild(btnSubtle);
                } else if (!debeMostrarSubtle && existenteSubtle) {
                    existenteSubtle.remove();
                }
            }

            const menuNotaLabel = card.querySelector('.menu-action-grade .col-menu-item-label');
            if (menuNotaLabel && app.estado.esEstadoConNota(intento.estado)) {
                menuNotaLabel.textContent = intento.nota !== null
                    ? `Editar nota (${formatearNota(intento.nota)})`
                    : 'Ingresar nota final';
            }

            if (app.flechas) {
                app.flechas.programarRedibujo();
            }
        },

        abrirEditorNota(uid) {
            this.cerrarMenus();
            this.cerrarEditorNota();

            const intento = app.estado.buscarIntentoResueltoPorUid(uid);
            if (!intento || !app.estado.esEstadoConNota(intento.estado)) return;

            const card = document.querySelector(`.card[data-uid="${uid}"]`);
            if (!card) return;

            limpiarHoverRadar();
            card.draggable = false;
            card.classList.add('editing-grade');

            card.querySelectorAll('.grade-trigger-btn').forEach(btn => {
                btn.classList.add('is-editing-hidden');
            });

            const valorInicial = intento.nota !== null ? formatearNota(intento.nota) : '';

            const form = document.createElement('form');
            form.className = 'card-grade-editor';
            form.setAttribute('novalidate', 'novalidate');

            const row = document.createElement('div');
            row.className = 'card-grade-editor-row';

            const label = document.createElement('span');
            label.className = 'card-grade-label';
            label.textContent = 'Nota';

            const input = document.createElement('input');
            input.type = 'text';
            input.inputMode = 'decimal';
            input.className = 'card-grade-input';
            input.placeholder = '1,0 - 7,0';
            input.maxLength = 5;
            input.autocomplete = 'off';
            input.value = valorInicial;
            input.setAttribute('aria-label', `Nota final de ${intento.nombre} (escala 1,0 a 7,0)`);

            const saveBtn = document.createElement('button');
            saveBtn.type = 'submit';
            saveBtn.className = 'card-grade-btn card-grade-save';
            saveBtn.title = 'Guardar nota (Enter)';
            saveBtn.setAttribute('aria-label', 'Guardar nota');
            saveBtn.textContent = '✓';

            const cancelBtn = document.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.className = 'card-grade-btn card-grade-cancel';
            cancelBtn.title = 'Cancelar (Esc)';
            cancelBtn.setAttribute('aria-label', 'Cancelar edición de nota');
            cancelBtn.textContent = '✕';

            row.appendChild(label);
            row.appendChild(input);
            row.appendChild(saveBtn);

            if (intento.nota !== null) {
                const clearBtn = document.createElement('button');
                clearBtn.type = 'button';
                clearBtn.className = 'card-grade-btn card-grade-clear';
                clearBtn.title = 'Quitar nota';
                clearBtn.setAttribute('aria-label', 'Quitar nota');
                clearBtn.textContent = '🗑';
                clearBtn.addEventListener('click', e => {
                    e.stopPropagation();
                    this.guardarEditorNota(uid, '', { reRenderCompleto: true });
                });
                row.appendChild(clearBtn);
            }

            row.appendChild(cancelBtn);

            const errorEl = document.createElement('div');
            errorEl.className = 'card-grade-error';
            errorEl.setAttribute('aria-live', 'polite');
            errorEl.hidden = true;

            form.appendChild(row);
            form.appendChild(errorEl);

            ['click', 'mousedown', 'pointerdown', 'dragstart'].forEach(evtName => {
                form.addEventListener(evtName, e => {
                    e.stopPropagation();
                    if (evtName === 'dragstart') e.preventDefault();
                });
            });

            input.addEventListener('input', () => {
                input.classList.remove('is-invalid');
                errorEl.hidden = true;
                errorEl.textContent = '';
            });

            cancelBtn.addEventListener('click', e => {
                e.stopPropagation();
                this.cerrarEditorNota();
            });

            form.addEventListener('submit', e => {
                e.preventDefault();
                e.stopPropagation();
                this.guardarEditorNota(uid, input.value, { reRenderCompleto: true });
            });

            const statusRow = card.querySelector('.card-status-row');
            const badgesRow = card.querySelector('.card-badges');
            if (statusRow && statusRow.nextSibling) {
                card.insertBefore(form, statusRow.nextSibling);
            } else if (badgesRow) {
                card.insertBefore(form, badgesRow);
            } else {
                card.appendChild(form);
            }

            editorNotaActivo = {
                uid,
                card,
                form,
                input,
                errorEl,
                valorInicial
            };

            card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
            input.focus();
            input.select();

            if (app.flechas) {
                app.flechas.programarRedibujo();
            }
        },

        guardarEditorNota(uid, valorTexto, opciones) {
            const opts = opciones || {};
            const res = app.estado.establecerNotaIntento(uid, valorTexto);

            if (!res.ok) {
                if (editorNotaActivo && editorNotaActivo.uid === uid) {
                    editorNotaActivo.input.classList.add('is-invalid');
                    editorNotaActivo.errorEl.textContent = res.error || 'Ingresa una nota entre 1,0 y 7,0.';
                    editorNotaActivo.errorEl.hidden = false;
                    editorNotaActivo.input.focus();
                }
                return false;
            }

            const cardActual = editorNotaActivo && editorNotaActivo.uid === uid
                ? editorNotaActivo.card
                : document.querySelector(`.card[data-uid="${uid}"]`);

            this.cerrarEditorNota();

            if (!res.sinCambios) {
                if (opts.reRenderCompleto) {
                    this.renderizar();
                } else {
                    this.actualizarVistaNotaEnTarjeta(cardActual, uid);
                    this.renderizarResumenAcademico();
                }
            }

            return true;
        },

        manejarClicFueraEditorNota() {
            if (!editorNotaActivo) return;

            const { uid, input, valorInicial } = editorNotaActivo;
            const actual = input.value.trim();

            if (actual === valorInicial.trim()) {
                this.cerrarEditorNota();
                return;
            }

            this.guardarEditorNota(uid, actual, { reRenderCompleto: false });
        },

        construirEstadoHtml(intento) {
            const partes = [];

            if (intento.estado === 'aprobado') {
                partes.push('<span class="status-pill status-aprobado">✓ Aprobado</span>');
            } else if (intento.estado === 'reprobado') {
                partes.push('<span class="status-pill status-reprobado">✕ Reprobado</span>');
            } else if (intento.estado === 'retiro_temprano') {
                partes.push('<span class="status-pill status-retiro-temprano">↩ Retiro temprano</span>');
                partes.push('<span class="status-meta-tag" title="No cuenta en el cálculo del PPA">Sin PPA</span>');
            } else if (intento.estado === 'retiro_unico') {
                partes.push('<span class="status-pill status-retiro-unico">★ Retiro único</span>');
                partes.push('<span class="status-meta-tag status-meta-unico" title="Retiro único (máx. 1 en la carrera) · No cuenta al PPA">Sin PPA</span>');
            }

            const puedeTenerNota = app.estado.esEstadoConNota(intento.estado);
            if (puedeTenerNota && intento.nota !== null) {
                const claseNota = (intento.nota < 4.0 || intento.estado === 'reprobado')
                    ? 'grade-pill grade-trigger-btn grade-reprobado'
                    : (intento.estado === 'aprobado'
                        ? 'grade-pill grade-trigger-btn grade-aprobado'
                        : 'grade-pill grade-trigger-btn grade-pendiente');
                const tooltipNota = intento.cred === 0
                    ? 'Clic para editar la nota (0 créditos: no pondera en el PPA)'
                    : 'Clic para editar la nota final';
                partes.push(
                    `<button type="button" class="${claseNota}" data-uid="${escaparHtml(intento.uid)}" title="${escaparHtml(tooltipNota)}">Nota ${escaparHtml(formatearNota(intento.nota))} <span class="grade-edit-icon" aria-hidden="true">✎</span></button>`
                );
            } else if (
                puedeTenerNota &&
                intento.nota === null &&
                (intento.estado === 'aprobado' || intento.estado === 'reprobado')
            ) {
                partes.push(
                    `<button type="button" class="grade-add-btn grade-trigger-btn" data-uid="${escaparHtml(intento.uid)}" title="Ingresar nota final (1,0 a 7,0)">+ Nota</button>`
                );
            }

            if (partes.length === 0) return '';
            return `<div class="card-status-row">${partes.join('')}</div>`;
        },

        renderizar(opciones) {
            const opts = opciones || {};
            this.cerrarMenus();
            this.cerrarEditorNota();
            focoFijadoUid = null;
            focoHoverUid = null;
            actualizarBannerFoco(null);

            const board = document.getElementById('board');
            app.flechas.establecerSuspendido(false);
            app.flechas.limpiarFoco();
            app.flechas.limpiar();
            board.innerHTML = '';

            const periodos = app.estado.obtenerPeriodos();
            const intentosResueltos = app.estado.obtenerIntentosResueltos();
            this.renderizarResumenAcademico(intentosResueltos);
            const mapaPeriodos = {};
            periodos.forEach(p => {
                mapaPeriodos[p.id] = p;
            });
            const mapaIntentos = {};
            intentosResueltos.forEach(it => {
                mapaIntentos[it.uid] = it;
            });
            ultimoMapaIntentos = mapaIntentos;
            const retiroUnicoGlobal = intentosResueltos.find(it => it.estado === 'retiro_unico') || null;

            periodos.forEach(periodo => {
                const column = document.createElement('div');
                const clasesColumna = ['column', `col-${periodo.tipo}`];
                if (periodo.congelado) clasesColumna.push('col-congelado');
                column.className = clasesColumna.join(' ');
                column.dataset.periodoId = periodo.id;
                column.dataset.periodoTipo = periodo.tipo;
                column.dataset.congelado = periodo.congelado ? 'true' : 'false';
                column.dataset.sem = periodo.numero;

                const intentosPeriodo = intentosResueltos.filter(r => r.periodoId === periodo.id);
                const totalCreditos = intentosPeriodo.reduce((sum, r) => sum + r.cred, 0);

                // Encabezado de columna con badge de periodo real y botón ⋮ siempre visible
                const header = document.createElement('div');
                header.className = 'col-header';

                const headerTop = document.createElement('div');
                headerTop.className = 'col-header-top';

                const titleBlock = document.createElement('div');
                titleBlock.className = 'col-title-block';

                let badgesHtml = '';
                if (periodo.congelado) {
                    badgesHtml = `
                        <span class="period-badge badge-congelado">❄️ Congelado</span>
                        <span class="period-subbadge">${escaparHtml(periodo.etiquetaCorta)}</span>
                    `;
                } else if (periodo.tipo === 'otono') {
                    badgesHtml = '<span class="period-badge badge-otono">1° Sem · Otoño</span>';
                } else if (periodo.tipo === 'primavera') {
                    badgesHtml = '<span class="period-badge badge-primavera">2° Sem · Primavera</span>';
                } else {
                    badgesHtml = '<span class="period-badge badge-tav">☀️ Verano (TAV)</span>';
                }

                titleBlock.innerHTML = `
                    <div class="col-title">${escaparHtml(periodo.titulo)}</div>
                    <div class="col-badges">${badgesHtml}</div>
                `;

                const menuColumna = this.crearMenuColumna(periodo, intentosPeriodo, periodos, column);
                headerTop.appendChild(titleBlock);
                headerTop.appendChild(menuColumna);

                const creditsEl = document.createElement('span');
                creditsEl.className = 'credits-counter';
                creditsEl.textContent = periodo.congelado && intentosPeriodo.length === 0
                    ? 'En pausa · 0 Créditos'
                    : `${totalCreditos} Créditos`;

                header.appendChild(headerTop);
                header.appendChild(creditsEl);
                column.appendChild(header);

                // Avisos o estados vacíos según tipo/congelado
                if (periodo.congelado && intentosPeriodo.length > 0) {
                    const warn = document.createElement('div');
                    warn.className = 'col-frozen-warning';
                    warn.textContent = `⚠️ Congelado con ${intentosPeriodo.length} ${intentosPeriodo.length === 1 ? 'ramo' : 'ramos'}. Muévelos o reactiva este semestre.`;
                    column.appendChild(warn);
                } else if (periodo.congelado && intentosPeriodo.length === 0) {
                    const emptyFrozen = document.createElement('div');
                    emptyFrozen.className = 'col-empty-state col-empty-frozen';
                    emptyFrozen.innerHTML = `
                        <div class="col-empty-icon" aria-hidden="true">❄️</div>
                        <div class="col-empty-title">Semestre en pausa</div>
                        <div class="col-empty-desc">No se cursan ramos en este periodo.</div>
                    `;
                    const btnReactivar = document.createElement('button');
                    btnReactivar.type = 'button';
                    btnReactivar.className = 'btn-inline-action';
                    btnReactivar.textContent = '▶ Reactivar semestre';
                    btnReactivar.addEventListener('click', () => {
                        this.manejarAlternarCongelado(periodo, intentosPeriodo, periodos);
                    });
                    emptyFrozen.appendChild(btnReactivar);
                    column.appendChild(emptyFrozen);
                } else if (periodo.tipo === 'tav' && intentosPeriodo.length === 0) {
                    const emptyTav = document.createElement('div');
                    emptyTav.className = 'col-empty-state col-empty-tav';
                    emptyTav.innerHTML = `
                        <div class="col-empty-icon" aria-hidden="true">☀️</div>
                        <div class="col-empty-title">Temporada Académica de Verano</div>
                        <div class="col-empty-desc">Arrastra ramos aquí para adelantar o recursar en verano.</div>
                    `;
                    column.appendChild(emptyTav);
                } else if (intentosPeriodo.length === 0) {
                    const emptyReg = document.createElement('div');
                    emptyReg.className = 'col-empty-state';
                    emptyReg.innerHTML = `
                        <div class="col-empty-desc">Semestre vacío. Arrastra ramos aquí o gestiona la columna desde ⋮</div>
                    `;
                    column.appendChild(emptyReg);
                }

                column.addEventListener('dragover', e => {
                    if (!column.classList.contains('invalid-dropzone')) {
                        e.preventDefault();
                        column.classList.add('drag-over');
                    }
                });

                column.addEventListener('dragleave', e => {
                    if (!column.contains(e.relatedTarget)) {
                        column.classList.remove('drag-over');
                    }
                });

                column.addEventListener('drop', e => {
                    e.preventDefault();
                    column.classList.remove('drag-over');
                    if (column.classList.contains('invalid-dropzone')) return;

                    const targetPeriodoId = column.dataset.periodoId;
                    const afterElement = getDragAfterElement(column, e.clientY);
                    const afterUid = afterElement ? afterElement.dataset.uid : null;

                    if (app.estado.moverIntento(app.estado.draggingUid, targetPeriodoId, afterUid)) {
                        this.renderizar();
                    }
                });

                intentosPeriodo.forEach(intento => {
                    const card = document.createElement('div');
                    const credClass = intento.isOPRSlot ? 'cred-opt' : `cred-${intento.cred}`;
                    const estadoClass = `estado-${intento.estado.replace('_', '-')}`;
                    const clasesCard = ['card', credClass, estadoClass];
                    if (intento.isOPRSlot && intento.oprSeleccionado) {
                        clasesCard.push('opr-elegido');
                    }

                    const errores = app.logica.validarIntento(intento, intentosResueltos);
                    if (errores.length > 0) clasesCard.push('invalid');

                    card.className = clasesCard.join(' ');
                    card.draggable = true;
                    card.dataset.uid = intento.uid;
                    card.dataset.sigla = intento.sigla;
                    card.dataset.cursoBaseId = intento.cursoBaseId;
                    card.dataset.estado = intento.estado;

                    // Fila superior: Título a la izquierda + [✓] y [⋮] a la derecha
                    const cardTop = document.createElement('div');
                    cardTop.className = 'card-top';

                    const titleGroup = document.createElement('div');
                    titleGroup.className = 'card-title-group';
                    titleGroup.innerHTML = `<div class="card-title">${escaparHtml(intento.nombre)} <span class="card-code">(${escaparHtml(intento.sigla)})</span></div>`;

                    const actionsGroup = document.createElement('div');
                    actionsGroup.className = 'card-actions';

                    const esAprobado = intento.estado === 'aprobado';
                    const checkBtn = document.createElement('button');
                    checkBtn.type = 'button';
                    checkBtn.className = `card-action-btn card-check-btn${esAprobado ? ' is-checked' : ''}`;
                    checkBtn.draggable = false;
                    checkBtn.setAttribute('aria-pressed', esAprobado ? 'true' : 'false');
                    checkBtn.setAttribute(
                        'aria-label',
                        esAprobado
                            ? `Desmarcar ${intento.nombre} como aprobado`
                            : `Marcar ${intento.nombre} como aprobado`
                    );
                    checkBtn.title = esAprobado
                        ? 'Aprobado (clic para volver a Pendiente)'
                        : 'Marcar como Aprobado (1 clic)';
                    checkBtn.textContent = '✓';
                    checkBtn.addEventListener('click', e => {
                        e.stopPropagation();
                        this.manejarAlternarAprobado(intento.uid);
                    });

                    const retiroUnicoEnOtro = retiroUnicoGlobal && retiroUnicoGlobal.uid !== intento.uid
                        ? retiroUnicoGlobal
                        : null;
                    const menuTarjeta = this.crearMenuTarjeta(intento, periodos, card, column, retiroUnicoEnOtro);

                    actionsGroup.appendChild(checkBtn);
                    actionsGroup.appendChild(menuTarjeta);

                    cardTop.appendChild(titleGroup);
                    cardTop.appendChild(actionsGroup);
                    card.appendChild(cardTop);

                    // Fila de estado (si no es pendiente o si tiene nota)
                    const estadoHtml = this.construirEstadoHtml(intento);
                    if (estadoHtml) {
                        const statusContainer = document.createElement('div');
                        statusContainer.innerHTML = estadoHtml;
                        const statusRowEl = statusContainer.firstElementChild;
                        this.vincularTriggersNota(statusRowEl, intento.uid);
                        card.appendChild(statusRowEl);
                    }

                    // Fila de badges (créditos, slot OPR, confirmado, anual, intento N° y acceso rápido + Nota en pendientes)
                    const badgesRow = document.createElement('div');
                    badgesRow.className = 'card-badges';
                    let badgesHtmlCard = `<span class="badge badge-creditos">${intento.cred}c</span>`;
                    if (intento.isOPRSlot && intento.oprSeleccionado) {
                        badgesHtmlCard += `<span class="badge badge-opr-slot" title="Espacio oficial ${escaparHtml(intento.cursoBaseId)}">${escaparHtml(intento.cursoBaseId)}</span>`;
                        if (intento.oprConfirmado) {
                            const tooltipConf = app.OPR_SEMESTRE_OFERTA
                                ? `Confirmado para ${app.OPR_SEMESTRE_OFERTA}`
                                : 'Confirmado para el próximo semestre';
                            badgesHtmlCard += `<span class="badge badge-opr-confirmado" title="${escaparHtml(tooltipConf)}">★ Confirmado</span>`;
                        }
                    }
                    if (intento.anual) {
                        badgesHtmlCard += '<span class="badge badge-anual">Anual</span>';
                    }
                    if (intento.numeroIntento > 1) {
                        badgesHtmlCard += `<span class="badge badge-intento" title="Intento ${intento.numeroIntento} de ${intento.totalIntentos}">${intento.numeroIntento}° intento</span>`;
                    }
                    if (intento.estado === 'pendiente' && intento.nota === null) {
                        badgesHtmlCard += `<button type="button" class="grade-add-btn grade-add-subtle grade-trigger-btn" data-uid="${escaparHtml(intento.uid)}" title="Ingresar nota final (1,0 a 7,0)">+ Nota</button>`;
                    }
                    badgesRow.innerHTML = badgesHtmlCard;
                    this.vincularTriggersNota(badgesRow, intento.uid);
                    card.appendChild(badgesRow);

                    // Zona separada exclusiva para elegir/cambiar OPR (sin interferir con estado ni nota)
                    if (intento.isOPRSlot) {
                        const oprBar = document.createElement('div');
                        oprBar.className = 'card-opr-bar';

                        const oprBtn = document.createElement('button');
                        oprBtn.type = 'button';
                        oprBtn.draggable = false;
                        oprBtn.className = intento.oprSeleccionado
                            ? 'card-opr-trigger is-selected'
                            : 'card-opr-trigger';
                        oprBtn.innerHTML = intento.oprSeleccionado
                            ? '<span aria-hidden="true">⇄</span><span>Cambiar OPR</span>'
                            : '<span aria-hidden="true">📚</span><span>Elegir OPR</span>';
                        oprBtn.title = intento.oprSeleccionado
                            ? `Cambiar el optativo asignado a ${intento.cursoBaseId}`
                            : `Elegir un optativo para ${intento.cursoBaseId}`;
                        oprBtn.addEventListener('click', e => {
                            e.stopPropagation();
                            this.abrirModalOPR(intento.uid);
                        });

                        oprBar.appendChild(oprBtn);
                        card.appendChild(oprBar);
                    }

                    // Acción rápida contextual para volver a tomar (reprobado o retirado)
                    const mostrarRetake = intento.estado === 'reprobado' ||
                        intento.estado === 'retiro_temprano' ||
                        intento.estado === 'retiro_unico';

                    if (mostrarRetake) {
                        const footer = document.createElement('div');
                        footer.className = 'card-quick-footer';

                        if (!intento.tieneIntentoPosterior) {
                            const retakeBtn = document.createElement('button');
                            retakeBtn.type = 'button';
                            retakeBtn.draggable = false;
                            retakeBtn.className = intento.estado === 'reprobado'
                                ? 'card-inline-btn card-retake-btn is-primary-retake'
                                : 'card-inline-btn card-retake-btn';
                            retakeBtn.textContent = '↻ Volver a tomar';
                            retakeBtn.title = 'Crear un nuevo intento en un semestre o TAV posterior';
                            retakeBtn.addEventListener('click', e => {
                                e.stopPropagation();
                                this.manejarVolverATomar(intento, periodos);
                            });
                            footer.appendChild(retakeBtn);
                        } else {
                            const siguiente = mapaIntentos[intento.siguienteIntentoUid];
                            const destinoTitulo = siguiente && siguiente.periodo
                                ? siguiente.periodo.titulo
                                : 'otro periodo';
                            const chip = document.createElement('button');
                            chip.type = 'button';
                            chip.draggable = false;
                            chip.className = 'card-retaken-chip';
                            chip.textContent = `↪ Retomado en ${destinoTitulo}`;
                            chip.title = 'Ir al siguiente intento de este ramo';
                            chip.addEventListener('click', e => {
                                e.stopPropagation();
                                if (siguiente) {
                                    this.resaltarTarjeta(siguiente.uid);
                                }
                            });
                            footer.appendChild(chip);
                        }

                        card.appendChild(footer);
                    }

                    // Nota del catálogo (si existe)
                    if (intento.notaCatalogo) {
                        const notaEl = document.createElement('div');
                        notaEl.className = 'card-nota';
                        notaEl.innerHTML = `<strong>Nota:</strong> ${escaparHtml(intento.notaCatalogo)}`;
                        card.appendChild(notaEl);
                        card.title = intento.notaCatalogo;
                    }

                    // Errores de validación
                    if (errores.length > 0) {
                        const errEl = document.createElement('div');
                        errEl.className = 'error-msg';
                        errEl.innerHTML = errores.map(e => `• ${escaparHtml(e)}`).join('<br>');
                        card.appendChild(errEl);
                    }

                    card.addEventListener('dragstart', e => {
                        if (e.target && e.target.closest && e.target.closest('.card-actions, .card-menu-dropdown, .card-grade-editor, button, input')) {
                            e.preventDefault();
                            return;
                        }
                        this.cerrarMenus();
                        this.cerrarEditorNota();
                        this.limpiarFoco();
                        app.estado.draggingUid = intento.uid;
                        card.classList.add('dragging');
                        setTimeout(() => { card.style.opacity = '0.5'; }, 0);

                        app.flechas.establecerSuspendido(true);

                        document.querySelectorAll('.column').forEach(col => {
                            const colPeriodo = mapaPeriodos[col.dataset.periodoId];
                            if (app.logica.esColumnaValidaParaIntento(intento, colPeriodo)) {
                                col.classList.add('valid-dropzone');
                            } else {
                                col.classList.add('invalid-dropzone');
                            }
                        });
                    });

                    card.addEventListener('dragend', () => {
                        app.estado.draggingUid = null;
                        card.classList.remove('dragging');
                        card.style.opacity = '1';
                        document.querySelectorAll('.column').forEach(col => {
                            col.classList.remove('invalid-dropzone', 'valid-dropzone', 'drag-over');
                        });

                        app.flechas.establecerSuspendido(false);
                    });

                    card.addEventListener('pointerenter', e => {
                        if (e.pointerType !== 'mouse') return;
                        if (focoFijadoUid || app.estado.draggingUid || this.tieneMenuAbierto() || this.tieneEditorNotaAbierto()) return;

                        focoHoverUid = intento.uid;
                        aplicarEstadoVisualFoco(intento.uid, false);
                    });

                    card.addEventListener('pointerleave', e => {
                        if (e.pointerType !== 'mouse') return;
                        if (focoFijadoUid || this.tieneMenuAbierto() || this.tieneEditorNotaAbierto()) return;

                        if (focoHoverUid === intento.uid) {
                            focoHoverUid = null;
                            aplicarEstadoVisualFoco(null, false);
                        }
                    });

                    card.addEventListener('click', e => {
                        if (e.target && e.target.closest && e.target.closest('button, a, input, select, .card-actions, .card-menu-wrapper, .card-grade-editor')) {
                            return;
                        }
                        if (this.tieneMenuAbierto() || this.tieneEditorNotaAbierto()) return;
                        e.stopPropagation();
                        this.fijarFocoTarjeta(intento.uid);
                    });

                    column.appendChild(card);
                });

                board.appendChild(column);
            });

            if (opts.resaltarPeriodoId) {
                this.resaltarColumna(opts.resaltarPeriodoId);
            }
            if (opts.resaltarTarjetaUid) {
                this.resaltarTarjeta(opts.resaltarTarjetaUid);
            }

            app.flechas.programarRedibujo();
        }
    };

    app.tablero = tablero;
})(window.MallaApp);
