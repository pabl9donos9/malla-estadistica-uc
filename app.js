// Punto de entrada de la aplicación: conecta controles, respaldo JSON, guardado automático y arranca el tablero.
window.MallaApp = window.MallaApp || {};

(function (app) {
    let temporizadorEstado = null;

    function formatearHora(isoString) {
        if (!isoString) return '';
        const fecha = new Date(isoString);
        if (Number.isNaN(fecha.getTime())) return '';
        return fecha.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
    }

    function formatearFechaHora(isoString) {
        if (!isoString) return 'No disponible';
        const fecha = new Date(isoString);
        if (Number.isNaN(fecha.getTime())) return 'No disponible';
        return fecha.toLocaleString('es-CL', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    function generarNombreArchivoRespaldo() {
        const ahora = new Date();
        const yyyy = ahora.getFullYear();
        const mm = String(ahora.getMonth() + 1).padStart(2, '0');
        const dd = String(ahora.getDate()).padStart(2, '0');
        return `respaldo-malla-estadistica-${yyyy}-${mm}-${dd}.json`;
    }

    function actualizarIndicadorGuardado(texto, claseEstado, volverAIdleConTexto) {
        const el = document.getElementById('autosave-status');
        if (!el) return;

        if (temporizadorEstado) {
            clearTimeout(temporizadorEstado);
            temporizadorEstado = null;
        }

        el.textContent = texto;
        el.className = `autosave-status visible ${claseEstado || 'saved-idle'}`;

        if (volverAIdleConTexto) {
            temporizadorEstado = setTimeout(() => {
                el.textContent = volverAIdleConTexto;
                el.className = 'autosave-status visible saved-idle';
                temporizadorEstado = null;
            }, 2600);
        }
    }

    function descargarRespaldoJSON() {
        const respaldo = app.estado.exportarRespaldo();
        const contenido = JSON.stringify(respaldo, null, 2);
        const nombreArchivo = generarNombreArchivoRespaldo();

        const blob = new Blob([contenido], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = nombreArchivo;
        document.body.appendChild(enlace);
        enlace.click();
        document.body.removeChild(enlace);
        setTimeout(() => URL.revokeObjectURL(url), 1000);

        const horaGuardado = formatearHora(app.estado.ultimoGuardadoEn);
        const textoIdle = horaGuardado
            ? `✓ Guardado automáticamente (${horaGuardado})`
            : '✓ Respaldo exportado';
        actualizarIndicadorGuardado('✓ Respaldo descargado correctamente', 'status-info', textoIdle);
    }

    function procesarArchivoImportado(archivo) {
        if (!archivo) return;

        const reader = new FileReader();
        reader.onload = () => {
            const contenido = typeof reader.result === 'string' ? reader.result : '';
            const resultado = app.estado.validarRespaldoJSON(contenido);

            if (!resultado.valida) {
                app.tablero.mostrarDialogo({
                    titulo: 'No se pudo importar el respaldo',
                    mensaje: `El archivo "${archivo.name}" está dañado o no es un respaldo válido. Tu malla actual no fue modificada.`,
                    listaErrores: resultado.errores,
                    textoConfirmar: 'Entendido',
                    soloAviso: true
                });
                return;
            }

            const resumen = resultado.resumen;
            const fechaRespaldo = formatearFechaHora(resumen.exportadoEn || resumen.actualizadoEn);
            const detalleHtml = `
                <div class="dialog-summary-box">
                    <div><strong>Periodos:</strong> ${resumen.cantidadPeriodos}</div>
                    <div><strong>Ramos registrados:</strong> ${resumen.cantidadIntentos}</div>
                    <div><strong>Notas ingresadas:</strong> ${resumen.cantidadNotas || 0}</div>
                    <div><strong>OPR seleccionados:</strong> ${resumen.cantidadOprElegidos}</div>
                    <div><strong>Fecha del respaldo:</strong> ${fechaRespaldo}</div>
                </div>
            `;

            app.tablero.mostrarDialogo({
                titulo: 'Importar respaldo',
                mensaje: `El archivo "${archivo.name}" es válido. ¿Deseas reemplazar tu progreso actual con este respaldo?`,
                detalleHtml,
                textoConfirmar: 'Sí, importar respaldo',
                textoCancelar: 'Cancelar',
                varianteConfirmar: 'btn-primary',
                soloAviso: false,
                onConfirmar: () => {
                    app.estado.importarTrayectoria(resultado.trayectoria);
                    app.tablero.renderizar();
                }
            });
        };

        reader.onerror = () => {
            app.tablero.mostrarDialogo({
                titulo: 'Error al leer el archivo',
                mensaje: 'No fue posible leer el archivo seleccionado. Intenta nuevamente.',
                textoConfirmar: 'Entendido',
                soloAviso: true
            });
        };

        reader.readAsText(archivo, 'utf-8');
    }

    function inicializar() {
        const btnAddSem = document.getElementById('btn-add-sem');
        const btnReset = document.getElementById('btn-reset');
        const btnToggleArrows = document.getElementById('btn-toggle-arrows');
        const btnClearFocus = document.getElementById('btn-clear-focus');
        const btnPpaInfo = document.getElementById('btn-ppa-info');
        const btnExportBackup = document.getElementById('btn-export-backup');
        const btnImportBackup = document.getElementById('btn-import-backup');
        const inputImportBackup = document.getElementById('input-import-backup');

        const oprModal = document.getElementById('opr-modal');
        const btnCloseModal = document.getElementById('close-modal');
        const btnClearOpr = document.getElementById('btn-clear-opr');
        const oprSearchInput = document.getElementById('opr-search-input');
        const oprSearchClear = document.getElementById('opr-search-clear');
        const oprFilterConfirmed = document.getElementById('opr-filter-confirmed');
        const oprFilterAll = document.getElementById('opr-filter-all');

        const dialogModal = document.getElementById('dialog-modal');
        const btnCloseDialog = document.getElementById('close-dialog-modal');
        const btnCancelDialog = document.getElementById('dialog-btn-cancel');
        const btnConfirmDialog = document.getElementById('dialog-btn-confirm');

        // Suscribirse a eventos de guardado automático
        app.estado.suscribirGuardado(evento => {
            if (evento.tipo === 'guardado') {
                const hora = formatearHora(evento.actualizadoEn);
                const textoIdle = hora
                    ? `✓ Guardado automáticamente (${hora})`
                    : '✓ Guardado automáticamente';
                actualizarIndicadorGuardado('✓ Guardado automáticamente', 'saved-flash', textoIdle);
            } else if (evento.tipo === 'importado') {
                const hora = formatearHora(evento.actualizadoEn);
                const textoIdle = hora
                    ? `✓ Guardado automáticamente (${hora})`
                    : '✓ Guardado automáticamente';
                actualizarIndicadorGuardado('✓ Respaldo importado y guardado automáticamente', 'saved-flash', textoIdle);
            } else if (evento.tipo === 'reiniciado') {
                actualizarIndicadorGuardado(
                    '↺ Malla reiniciada y progreso guardado eliminado',
                    'status-info',
                    'Malla original (sin cambios guardados)'
                );
            } else if (evento.tipo === 'error-storage') {
                actualizarIndicadorGuardado(
                    '⚠ No se pudo guardar en este navegador (usa Exportar respaldo)',
                    'status-warning'
                );
            }
        });

        // Cargar progreso guardado en localStorage al iniciar
        const carga = app.estado.cargarDesdeStorage();
        if (carga.cargado) {
            const hora = formatearHora(app.estado.ultimoGuardadoEn);
            const texto = hora
                ? `✓ Guardado automáticamente (${hora})`
                : '✓ Progreso cargado automáticamente';
            actualizarIndicadorGuardado(texto, 'saved-idle');
        } else if (carga.motivo === 'corrupto') {
            actualizarIndicadorGuardado(
                '⚠ El progreso guardado estaba dañado; se cargó la malla original',
                'status-warning'
            );
        }

        // Eventos del modal OPR
        btnCloseModal.addEventListener('click', () => {
            app.tablero.cerrarModalOPR();
        });

        oprModal.addEventListener('click', e => {
            if (e.target === oprModal) {
                app.tablero.cerrarModalOPR();
            }
        });

        btnClearOpr.addEventListener('click', () => {
            const uidEditado = app.estado.currentOptToEditUid;
            app.estado.limpiarOPR(uidEditado);
            app.tablero.cerrarModalOPR();
            app.tablero.renderizar({ resaltarTarjetaUid: uidEditado });
        });

        if (oprSearchInput) {
            oprSearchInput.addEventListener('input', e => {
                app.tablero.actualizarBusquedaOPR(e.target.value);
            });
        }

        if (oprSearchClear) {
            oprSearchClear.addEventListener('click', () => {
                if (oprSearchInput) {
                    oprSearchInput.value = '';
                    oprSearchInput.focus();
                }
                app.tablero.actualizarBusquedaOPR('');
            });
        }

        if (oprFilterConfirmed) {
            oprFilterConfirmed.addEventListener('click', () => {
                app.tablero.actualizarFiltroOPR('confirmados');
            });
        }

        if (oprFilterAll) {
            oprFilterAll.addEventListener('click', () => {
                app.tablero.actualizarFiltroOPR('todos');
            });
        }

        // Eventos del modal de confirmación/avisos
        btnCloseDialog.addEventListener('click', () => app.tablero.cerrarDialogo());
        btnCancelDialog.addEventListener('click', () => app.tablero.cerrarDialogo());
        btnConfirmDialog.addEventListener('click', () => app.tablero.ejecutarConfirmacionDialogo());

        dialogModal.addEventListener('click', e => {
            if (e.target === dialogModal) {
                app.tablero.cerrarDialogo();
            }
        });

        document.addEventListener('pointerdown', e => {
            if (!e.target.closest('.col-menu-wrapper, .card-menu-wrapper')) {
                app.tablero.cerrarMenus();
            }
            if (app.tablero.tieneEditorNotaAbierto() && !e.target.closest('.card-grade-editor')) {
                app.tablero.manejarClicFueraEditorNota(e);
            }
            if (app.tablero.tieneFocoFijado() && !e.target.closest('.card, #focus-banner, #btn-toggle-arrows')) {
                app.tablero.limpiarFoco();
            }
        });

        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                if (app.tablero.tieneEditorNotaAbierto()) {
                    app.tablero.cerrarEditorNota();
                } else if (app.tablero.tieneMenuAbierto()) {
                    app.tablero.cerrarMenus();
                } else if (dialogModal.style.display === 'flex') {
                    app.tablero.cerrarDialogo();
                } else if (oprModal.style.display === 'flex') {
                    app.tablero.cerrarModalOPR();
                } else if (app.tablero.tieneFocoFijado()) {
                    app.tablero.limpiarFoco();
                }
            }
        });

        if (btnClearFocus) {
            btnClearFocus.addEventListener('click', () => {
                app.tablero.limpiarFoco();
            });
        }

        if (btnPpaInfo) {
            btnPpaInfo.addEventListener('click', () => {
                app.tablero.mostrarDialogo({
                    titulo: 'ℹ️ Cómo se calcula el PPA',
                    mensaje: 'El Promedio Ponderado Acumulado (PPA) se calcula automáticamente con la fórmula oficial UC:',
                    detalleHtml: `
                        <div class="dialog-summary-box">
                            <div style="text-align:center; font-size:1.05em; font-weight:700; color:#1d4ed8; margin-bottom:8px;">
                                PPA = Σ(Nota final × Créditos) / Σ(Créditos)
                            </div>
                            <ul class="dialog-inline-list">
                                <li><strong>Incluye:</strong> todos los intentos con nota ingresada (tanto aprobados como reprobados, incluso si recursaste un ramo).</li>
                                <li><strong>Excluye:</strong> ramos sin nota, <em>Retiro temprano</em>, <em>Retiro único</em> y ramos de 0 créditos.</li>
                                <li><strong>Escala:</strong> notas de <code>1,0</code> a <code>7,0</code> (puedes escribir con coma o punto).</li>
                            </ul>
                        </div>
                    `,
                    textoConfirmar: 'Entendido',
                    soloAviso: true
                });
            });
        }

        // Controles principales
        btnAddSem.addEventListener('click', () => {
            const res = app.estado.agregarSemestre();
            if (!res.ok) {
                if (res.motivo === 'limite') {
                    app.tablero.mostrarAvisoLimitePeriodos(res.max);
                }
                return;
            }
            app.tablero.renderizar({ resaltarPeriodoId: res.periodoId });
        });

        btnExportBackup.addEventListener('click', () => {
            descargarRespaldoJSON();
        });

        btnImportBackup.addEventListener('click', () => {
            inputImportBackup.value = '';
            inputImportBackup.click();
        });

        inputImportBackup.addEventListener('change', e => {
            const archivo = e.target.files && e.target.files[0];
            if (archivo) {
                procesarArchivoImportado(archivo);
            }
            inputImportBackup.value = '';
        });

        btnReset.addEventListener('click', () => {
            app.tablero.mostrarDialogo({
                titulo: '↺ Reiniciar Malla',
                mensaje: '¿Seguro que quieres reiniciar la malla a su estado original de 10 semestres?',
                detalleHtml: `
                    <div class="dialog-warning-box">
                        Se perderán todos los cambios realizados (estados de ramos, notas ingresadas, intentos de recursado, ramos movidos, OPR elegidos y semestres agregados) y también se borrará el progreso guardado automáticamente en este navegador.
                    </div>
                `,
                textoConfirmar: 'Sí, reiniciar malla',
                textoCancelar: 'Cancelar',
                varianteConfirmar: 'btn-danger',
                soloAviso: false,
                onConfirmar: () => {
                    app.estado.reiniciar();
                    app.tablero.renderizar();
                }
            });
        });

        btnToggleArrows.addEventListener('click', e => {
            app.estado.showArrows = !app.estado.showArrows;
            const btn = e.currentTarget;
            if (app.estado.showArrows) {
                btn.textContent = '↗ Ocultar todas las flechas';
                btn.classList.add('active');
                btn.setAttribute('aria-pressed', 'true');
            } else {
                btn.textContent = '↗ Mostrar todas las flechas';
                btn.classList.remove('active');
                btn.setAttribute('aria-pressed', 'false');
            }
            app.flechas.dibujar();
        });

        window.addEventListener('resize', () => {
            app.flechas.programarRedibujo();
        });

        app.flechas.inicializarObservadores();
        app.tablero.renderizar();
    }

    document.addEventListener('DOMContentLoaded', inicializar);
})(window.MallaApp);
