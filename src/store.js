import { create } from 'zustand'

export const useStore = create((set) => ({
  // Geometry
  geometry: 'Cube',
  setGeometry: (geometry) => set({ geometry }),
  
  // Material
  materialType: 'Glass',
  setMaterialType: (type) => set({ materialType: type }),
  materialColor: '#ffffff',
  setMaterialColor: (color) => set({ materialColor: color }),
  
  // Lighting
  lightingPreset: 'city',
  setLightingPreset: (preset) => set({ lightingPreset: preset }),
  lightingIntensity: 1,
  setLightingIntensity: (intensity) => set({ lightingIntensity: intensity }),
}))
