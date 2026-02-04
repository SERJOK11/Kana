import React, { useState, useEffect, useRef } from 'react';
import { useAudio } from '../../context/AssistantContext';
import { STORAGE_KEY_INPUT, STORAGE_KEY_OUTPUT, STORAGE_KEY_NOISE } from '../../constants';
import { loadStoredDevice } from '../../utils/storage';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export default function AudioSettingsDropdown({ onClose }) {
  const { setAudioSettings, isListening, stopAudio, startAudio } = useAudio();
  const [inputDevices, setInputDevices] = useState([]);
  const [outputDevices, setOutputDevices] = useState([]);
  const [selectedInputIndex, setSelectedInputIndex] = useState(null);
  const [selectedOutputIndex, setSelectedOutputIndex] = useState(null);
  const [noiseSuppression, setNoiseSuppression] = useState(
    () => localStorage.getItem(STORAGE_KEY_NOISE) !== 'false'
  );
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) onClose();
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  useEffect(() => {
    async function loadDevices() {
      try {
        const res = await fetch(`${API_BASE}/api/devices`);
        const data = await res.json();
        if (data.error) {
          setFetchError(data.error);
          return;
        }
        const inputs = data.inputs || [];
        const outputs = data.outputs || [];
        setInputDevices(inputs);
        setOutputDevices(outputs);

        const storedInput = loadStoredDevice(STORAGE_KEY_INPUT);
        const storedOutput = loadStoredDevice(STORAGE_KEY_OUTPUT);
        const inputIndex = storedInput?.index != null ? storedInput.index : null;
        const outputIndex = storedOutput?.index != null ? storedOutput.index : null;
        setSelectedInputIndex(inputIndex);
        setSelectedOutputIndex(outputIndex);

        const inputDev = inputIndex != null ? inputs.find((d) => d.index === inputIndex) : null;
        const outputDev = outputIndex != null ? outputs.find((d) => d.index === outputIndex) : null;
        setAudioSettings((prev) => ({
          ...prev,
          inputDevice: inputDev ? { index: inputDev.index, name: inputDev.name } : { index: null, name: '' },
          outputDevice: outputDev ? { index: outputDev.index, name: outputDev.name } : { index: null, name: '' },
          noiseSuppression,
        }));
      } catch (err) {
        setFetchError(err.message || 'Не удалось загрузить устройства');
        console.error('Failed to load devices:', err);
      } finally {
        setLoading(false);
      }
    }
    loadDevices();
  }, []);

  const handleDeviceChange = (deviceType, val) => {
    const storageKey = deviceType === 'input' ? STORAGE_KEY_INPUT : STORAGE_KEY_OUTPUT;
    const devices = deviceType === 'input' ? inputDevices : outputDevices;
    const otherDevices = deviceType === 'input' ? outputDevices : inputDevices;
    const otherIndex = deviceType === 'input' ? selectedOutputIndex : selectedInputIndex;

    if (val === 'default') {
      const obj = { index: null, name: '' };
      if (deviceType === 'input') setSelectedInputIndex(null);
      else setSelectedOutputIndex(null);
      localStorage.setItem(storageKey, JSON.stringify(obj));
      setAudioSettings((prev) => ({
        ...prev,
        [deviceType === 'input' ? 'inputDevice' : 'outputDevice']: obj,
      }));
      if (isListening) {
        stopAudio();
        const otherDev = otherIndex != null ? otherDevices.find((d) => d.index === otherIndex) : otherDevices[0];
        const payload = deviceType === 'input'
          ? { inputDevice: obj, outputDevice: otherDev ? { index: otherDev.index, name: otherDev.name } : undefined }
          : { outputDevice: obj, inputDevice: otherDev ? { index: otherDev.index, name: otherDev.name } : undefined };
        setTimeout(() => startAudio(payload), 1000);
      }
      return;
    }

    const index = parseInt(val, 10);
    if (Number.isNaN(index)) return;
    const device = devices.find((d) => d.index === index);
    const obj = { index, name: device?.name || '' };
    if (deviceType === 'input') setSelectedInputIndex(index);
    else setSelectedOutputIndex(index);
    localStorage.setItem(storageKey, JSON.stringify(obj));
    setAudioSettings((prev) => ({
      ...prev,
      [deviceType === 'input' ? 'inputDevice' : 'outputDevice']: obj,
    }));
    if (isListening) {
      stopAudio();
      const otherDev = otherIndex != null ? otherDevices.find((d) => d.index === otherIndex) : otherDevices[0];
      const payload = deviceType === 'input'
        ? { inputDevice: obj, outputDevice: otherDev ? { index: otherDev.index, name: otherDev.name } : undefined }
        : { outputDevice: obj, inputDevice: otherDev ? { index: otherDev.index, name: otherDev.name } : undefined };
      setTimeout(() => startAudio(payload), 1000);
    }
  };

  const handleNoiseChange = (e) => {
    const value = e.target.checked;
    setNoiseSuppression(value);
    localStorage.setItem(STORAGE_KEY_NOISE, String(value));
    setAudioSettings((prev) => ({ ...prev, noiseSuppression: value }));
  };

  return (
    <div
      ref={dropdownRef}
      className="absolute right-0 top-full mt-2 w-72 bg-zinc-800 border border-zinc-700 rounded-lg shadow-xl z-50 p-3"
    >
      <div className="text-sm text-zinc-300 font-medium mb-3">Настройки аудио</div>

      {loading ? (
        <div className="text-xs text-zinc-500">Загрузка устройств...</div>
      ) : fetchError ? (
        <div className="text-xs text-red-400">{fetchError}</div>
      ) : (
        <>
          <div className="mb-3">
            <label className="block text-xs text-zinc-400 mb-1">Микрофон</label>
            <select
              value={selectedInputIndex === null ? 'default' : String(selectedInputIndex)}
              onChange={(e) => handleDeviceChange('input', e.target.value)}
              className="w-full px-2 py-1.5 rounded bg-zinc-700 border border-zinc-600 text-zinc-100 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="default">По умолчанию</option>
              {inputDevices.map((d) => (
                <option key={d.index} value={String(d.index)}>
                  {d.name || `Микрофон ${d.index}`}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-3">
            <label className="block text-xs text-zinc-400 mb-1">Динамик</label>
            <select
              value={selectedOutputIndex === null ? 'default' : String(selectedOutputIndex)}
              onChange={(e) => handleDeviceChange('output', e.target.value)}
              className="w-full px-2 py-1.5 rounded bg-zinc-700 border border-zinc-600 text-zinc-100 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="default">По умолчанию</option>
              {outputDevices.map((d) => (
                <option key={d.index} value={String(d.index)}>
                  {d.name || `Динамик ${d.index}`}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="noise-suppression"
              checked={noiseSuppression}
              onChange={handleNoiseChange}
              className="w-4 h-4 rounded bg-zinc-700 border-zinc-600 text-emerald-500 focus:ring-emerald-500 focus:ring-offset-0"
            />
            <label htmlFor="noise-suppression" className="text-xs text-zinc-300">
              Шумоподавление
            </label>
          </div>
          <p className="text-xs text-zinc-500 mt-2">Перезапустите KANA для применения устройств.</p>
        </>
      )}
    </div>
  );
}
