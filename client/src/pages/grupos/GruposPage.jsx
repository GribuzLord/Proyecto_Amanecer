import { useEffect, useMemo, useState } from 'react';
import api from '../../api/axios';

const PRIVILEGIO_LABELS = {
  anciano: { label: 'Anciano', badge: 'bg-brand-50 text-brand-700 border-brand-200' },
  siervo_ministerial: { label: 'Siervo ministerial', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  publicador_bautizado: { label: 'Publicador bautizado', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
  publicador_no_bautizado: { label: 'Publicador no bautizado', badge: 'bg-slate-50 text-slate-500 border-slate-200' },
};

function normalizeStr(str) {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export default function GruposPage() {
  const [varones, setVarones] = useState([]);
  const [cantidadGrupos, setCantidadGrupos] = useState(3);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [filterGrupo, setFilterGrupo] = useState('todos'); // 'todos' | 'sin_grupo' | '1' | '2' ...
  const [searchTerm, setSearchTerm] = useState('');

  const [resetModal, setResetModal] = useState(false);
  const [resetScope, setResetScope] = useState('todos');
  const [resetting, setResetting] = useState(false);

  const [removeGroupModal, setRemoveGroupModal] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  const [toast, setToast] = useState('');

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }

  async function cargar() {
    try {
      setLoading(true);
      setErrorMsg('');
      const { data } = await api.get('/grupos');
      setCantidadGrupos(data.cantidadGrupos || 3);
      setVarones(data.varones || []);
    } catch (err) {
      console.error(err);
      setErrorMsg('No se pudo cargar la lista de varones.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  const gruposArray = useMemo(
    () => Array.from({ length: cantidadGrupos }, (_, i) => i + 1),
    [cantidadGrupos]
  );

  const conteosPorGrupo = useMemo(() => {
    const counts = { todos: varones.length, sin_grupo: 0 };
    gruposArray.forEach((g) => {
      counts[String(g)] = 0;
    });
    varones.forEach((v) => {
      if (v.grupo == null) {
        counts.sin_grupo += 1;
      } else {
        const key = String(v.grupo);
        counts[key] = (counts[key] || 0) + 1;
      }
    });
    return counts;
  }, [varones, gruposArray]);

  const varonesFiltrados = useMemo(() => {
    const cleanSearch = normalizeStr(searchTerm.trim());
    return varones
      .filter((v) => {
        if (filterGrupo === 'sin_grupo') return v.grupo == null;
        if (filterGrupo !== 'todos') return String(v.grupo) === String(filterGrupo);
        return true;
      })
      .filter((v) => (cleanSearch ? normalizeStr(v.nombre).includes(cleanSearch) : true))
      .sort((a, b) => {
        const ga = a.grupo ?? 9999;
        const gb = b.grupo ?? 9999;
        if (ga !== gb) return ga - gb;
        return a.nombre.localeCompare(b.nombre, 'es');
      });
  }, [varones, filterGrupo, searchTerm]);

  async function handleGrupoChange(varon, nuevoGrupoStr) {
    const nuevoGrupo = nuevoGrupoStr === '' ? null : Number(nuevoGrupoStr);
    const prevVarones = varones;

    setVarones((prev) =>
      prev.map((v) => (v.id === varon.id ? { ...v, grupo: nuevoGrupo } : v))
    );

    try {
      await api.patch(`/grupos/varones/${varon.id}`, { grupo: nuevoGrupo });
    } catch (err) {
      console.error(err);
      setVarones(prevVarones);
      showToast('Error al actualizar el grupo.');
    }
  }

  async function handleCheckboxToggle(varon, campo) {
    const valorActual = Boolean(varon.controlGrupos?.[campo]);
    const nuevoControl = {
      ...varon.controlGrupos,
      [campo]: !valorActual,
    };
    const prevVarones = varones;

    setVarones((prev) =>
      prev.map((v) => (v.id === varon.id ? { ...v, controlGrupos: nuevoControl } : v))
    );

    try {
      await api.patch(`/grupos/varones/${varon.id}`, {
        controlGrupos: { [campo]: !valorActual },
      });
    } catch (err) {
      console.error(err);
      setVarones(prevVarones);
      showToast('Error al guardar el cambio.');
    }
  }

  async function handleAddGrupo() {
    if (cantidadGrupos >= 20 || savingConfig) return;
    const nuevaCantidad = cantidadGrupos + 1;
    setSavingConfig(true);
    try {
      await api.patch('/grupos/config', { cantidadGrupos: nuevaCantidad });
      setCantidadGrupos(nuevaCantidad);
      showToast(`Grupo ${nuevaCantidad} agregado.`);
    } catch (err) {
      console.error(err);
      showToast('No se pudo agregar el grupo.');
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleRemoveLastGrupo() {
    if (cantidadGrupos <= 1 || savingConfig) return;
    const nuevaCantidad = cantidadGrupos - 1;
    setSavingConfig(true);
    try {
      await api.patch('/grupos/config', { cantidadGrupos: nuevaCantidad });
      setCantidadGrupos(nuevaCantidad);
      setVarones((prev) =>
        prev.map((v) => (v.grupo && v.grupo > nuevaCantidad ? { ...v, grupo: null } : v))
      );
      if (filterGrupo === String(cantidadGrupos)) {
        setFilterGrupo('todos');
      }
      setRemoveGroupModal(false);
      showToast(`Grupo ${cantidadGrupos} eliminado.`);
    } catch (err) {
      console.error(err);
      showToast('No se pudo eliminar el grupo.');
    } finally {
      setSavingConfig(false);
    }
  }

  function openResetModal() {
    setResetScope(filterGrupo !== 'todos' ? filterGrupo : 'todos');
    setResetModal(true);
  }

  async function confirmReset() {
    setResetting(true);
    try {
      await api.post('/grupos/reiniciar', { grupo: resetScope });
      setVarones((prev) =>
        prev.map((v) => {
          const aplica =
            resetScope === 'todos' ||
            (resetScope === 'sin_grupo' && v.grupo == null) ||
            String(v.grupo) === String(resetScope);
          if (!aplica) return v;
          return {
            ...v,
            controlGrupos: {
              presidencia: false,
              consejeroSalaAuxiliar: false,
              lecturaLibro: false,
              lecturaAtalaya: false,
            },
          };
        })
      );
      setResetModal(false);
      showToast('Casillas reiniciadas correctamente.');
    } catch (err) {
      console.error(err);
      showToast('Error al reiniciar las casillas.');
    } finally {
      setResetting(false);
    }
  }

  const ultimoGrupoConMiembros = conteosPorGrupo[String(cantidadGrupos)] || 0;

  return (
    <div className="pb-12">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-800 mb-1">Grupos de Varones</h2>
          <p className="text-sm text-slate-500">
            Organiza a los varones por grupo y lleva el control de presidencia, consejero de sala auxiliar, lectura del libro y lectura de La Atalaya.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={() => {
                if (ultimoGrupoConMiembros > 0) {
                  setRemoveGroupModal(true);
                } else {
                  handleRemoveLastGrupo();
                }
              }}
              disabled={cantidadGrupos <= 1 || savingConfig}
              className="px-3 py-2 text-slate-500 hover:bg-slate-50 hover:text-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-sm font-semibold border-r border-slate-200"
              title={`Quitar Grupo ${cantidadGrupos}`}
            >
              −
            </button>
            <span className="px-3 py-2 text-xs font-semibold text-slate-600 select-none">
              {cantidadGrupos} {cantidadGrupos === 1 ? 'grupo' : 'grupos'}
            </span>
            <button
              type="button"
              onClick={handleAddGrupo}
              disabled={cantidadGrupos >= 20 || savingConfig}
              className="px-3 py-2 text-brand-600 hover:bg-brand-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-sm font-semibold border-l border-slate-200"
              title={`Agregar Grupo ${cantidadGrupos + 1}`}
            >
              + Grupo
            </button>
          </div>

          <button
            type="button"
            onClick={openResetModal}
            className="bg-white border border-slate-300 hover:bg-red-50 hover:border-red-200 hover:text-red-600 text-slate-700 text-sm font-semibold px-4 py-2 rounded-xl transition-colors shadow-sm flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Reiniciar casillas
          </button>
        </div>
      </div>

      {/* Barra de búsqueda y filtros por grupo */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 mb-6 shadow-sm space-y-4">
        <div className="relative">
          <svg
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
          </svg>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar varón por nombre..."
            className="w-full pl-10 pr-9 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-shadow"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              title="Limpiar búsqueda"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFilterGrupo('todos')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              filterGrupo === 'todos'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Todos
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${filterGrupo === 'todos' ? 'bg-white/20 text-white' : 'bg-white text-slate-500'}`}>
              {conteosPorGrupo.todos}
            </span>
          </button>

          {gruposArray.map((num) => {
            const key = String(num);
            const active = filterGrupo === key;
            return (
              <button
                key={num}
                type="button"
                onClick={() => setFilterGrupo(key)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                  active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Grupo {num}
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-white text-slate-500'}`}>
                  {conteosPorGrupo[key] || 0}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setFilterGrupo('sin_grupo')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              filterGrupo === 'sin_grupo'
                ? 'bg-slate-700 text-white shadow-sm'
                : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
            }`}
          >
            Sin grupo
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${filterGrupo === 'sin_grupo' ? 'bg-white/20 text-white' : 'bg-white text-slate-500'}`}>
              {conteosPorGrupo.sin_grupo}
            </span>
          </button>
        </div>
      </div>

      {/* Tabla principal */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600" />
          </div>
        ) : errorMsg ? (
          <div className="p-8 text-center text-sm text-red-600">{errorMsg}</div>
        ) : varonesFiltrados.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-500">
              {varones.length === 0
                ? 'Aún no hay varones registrados en el módulo de Hermanos.'
                : 'No se encontraron varones con el filtro actual.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-left border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Nombre</th>
                  <th className="px-4 py-3 font-semibold w-40">Grupo</th>
                  <th className="px-4 py-3 font-semibold text-center whitespace-nowrap">Presidencia</th>
                  <th className="px-4 py-3 font-semibold text-center whitespace-nowrap">Consejero de sala auxiliar</th>
                  <th className="px-4 py-3 font-semibold text-center whitespace-nowrap">Lectura del libro</th>
                  <th className="px-4 py-3 font-semibold text-center whitespace-nowrap">Lectura de la Atalaya</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {varonesFiltrados.map((v) => {
                  const puedePresidir = v.privilegio === 'anciano' || v.privilegio === 'siervo_ministerial';
                  const privInfo = PRIVILEGIO_LABELS[v.privilegio] || {
                    label: v.privilegio,
                    badge: 'bg-slate-100 text-slate-600 border-slate-200',
                  };

                  return (
                    <tr key={v.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                          <span className="font-medium text-slate-800">{v.nombre}</span>
                          <span className={`inline-block w-fit text-[10px] font-semibold px-2 py-0.5 rounded-full border ${privInfo.badge}`}>
                            {privInfo.label}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <select
                          value={v.grupo ?? ''}
                          onChange={(e) => handleGrupoChange(v, e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-colors"
                        >
                          <option value="">Sin grupo</option>
                          {gruposArray.map((num) => (
                            <option key={num} value={num}>
                              Grupo {num}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-4 py-3 text-center">
                        {puedePresidir ? (
                          <input
                            type="checkbox"
                            checked={Boolean(v.controlGrupos?.presidencia)}
                            onChange={() => handleCheckboxToggle(v, 'presidencia')}
                            aria-label={`Presidencia para ${v.nombre}`}
                            className="w-5 h-5 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer accent-brand-600"
                          />
                        ) : (
                          <span
                            className="text-slate-300 select-none text-base font-medium"
                            title="Disponible solo para ancianos y siervos ministeriales"
                          >
                            —
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-center">
                        {puedePresidir ? (
                          <input
                            type="checkbox"
                            checked={Boolean(v.controlGrupos?.consejeroSalaAuxiliar)}
                            onChange={() => handleCheckboxToggle(v, 'consejeroSalaAuxiliar')}
                            aria-label={`Consejero de sala auxiliar para ${v.nombre}`}
                            className="w-5 h-5 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer accent-brand-600"
                          />
                        ) : (
                          <span
                            className="text-slate-300 select-none text-base font-medium"
                            title="Disponible solo para ancianos y siervos ministeriales"
                          >
                            —
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(v.controlGrupos?.lecturaLibro)}
                          onChange={() => handleCheckboxToggle(v, 'lecturaLibro')}
                          aria-label={`Lectura del libro para ${v.nombre}`}
                          className="w-5 h-5 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer accent-brand-600"
                        />
                      </td>

                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(v.controlGrupos?.lecturaAtalaya)}
                          onChange={() => handleCheckboxToggle(v, 'lecturaAtalaya')}
                          aria-label={`Lectura de la Atalaya para ${v.nombre}`}
                          className="w-5 h-5 rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer accent-brand-600"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal confirmar reinicio de casillas */}
      {resetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl">
            <div className="p-6">
              <div className="w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center mb-4">
                <svg className="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-slate-800 mb-2">Reiniciar casillas</h3>
              <p className="text-sm text-slate-500 mb-4">
                Esto desmarcará Presidencia, Consejero de sala auxiliar, Lectura del libro y Lectura de la Atalaya sin afectar las habilitaciones del editor de programas.
              </p>

              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                ¿Qué deseas reiniciar?
              </label>
              <select
                value={resetScope}
                onChange={(e) => setResetScope(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="todos">Todos los varones</option>
                {gruposArray.map((num) => (
                  <option key={num} value={String(num)}>
                    Solo Grupo {num}
                  </option>
                ))}
                <option value="sin_grupo">Solo Sin grupo</option>
              </select>
            </div>
            <div className="bg-slate-50 px-6 py-4 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setResetModal(false)}
                disabled={resetting}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmReset}
                disabled={resetting}
                className="px-4 py-2 text-sm font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors shadow-sm disabled:opacity-60"
              >
                {resetting ? 'Reiniciando...' : 'Sí, reiniciar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal confirmar eliminación del último grupo si tiene miembros */}
      {removeGroupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl">
            <div className="p-6">
              <h3 className="text-lg font-bold text-slate-800 mb-2">¿Quitar Grupo {cantidadGrupos}?</h3>
              <p className="text-sm text-slate-500">
                Actualmente hay <strong className="text-slate-700">{ultimoGrupoConMiembros}</strong>{' '}
                {ultimoGrupoConMiembros === 1 ? 'varón asignado' : 'varones asignados'} al Grupo {cantidadGrupos}. Si lo quitas, pasarán a quedar como <strong>Sin grupo</strong>.
              </p>
            </div>
            <div className="bg-slate-50 px-6 py-4 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setRemoveGroupModal(false)}
                disabled={savingConfig}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleRemoveLastGrupo}
                disabled={savingConfig}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors shadow-sm disabled:opacity-60"
              >
                {savingConfig ? 'Quitando...' : 'Sí, quitar grupo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-800 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium">
          {toast}
        </div>
      )}
    </div>
  );
}
