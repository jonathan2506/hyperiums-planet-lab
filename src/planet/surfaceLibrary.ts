import type { PlanetKind } from '../agro/config.ts';

export interface SurfaceOption { id:string; name:string; description:string; url:string }
// Catalogue order defines the blend sequence in version 4 planet codes.
export const surfaceLibrary: Record<PlanetKind,readonly SurfaceOption[]> = {
  agro:[
    {id:'original',name:'Verdant continents · original',description:'Lush forested continents and inland seas. Raise the water level to open broad oceans.',url:'/planets/agro/surface.png'},
    {id:'alderaan',name:'Alderaan · temperate forests',description:'Emerald forests, subtle rocky highlands and ochre desert plains, inspired by Alderaan, Endor and Naboo.',url:'/planets/agro/surface-alderaan.png'},
  ],
  techno:[
    {id:'original',name:'Patchwork Districts',description:'Blue-grey city blocks meet at different angles between rugged ridges.',url:'/planets/techno/surface-districts.png'},
    {id:'viaducts',name:'Long Viaducts',description:'Paired transit lines cross open slate plains and branch into isolated cities.',url:'/planets/techno/surface-viaducts.png'},
    {id:'prism-yards',name:'Prism Yards',description:'Pale triangular yards and dark, slanted roof fields form broad chevrons across indigo plains.',url:'/planets/techno/surface-prism-yards.png'},
  ],
  minero:[
    {id:'original',name:'Mineral bands · original',description:'The original sweeping rust, ochre and dark mineral formations.',url:'/planets/minero/surface.png'},
    {id:'mars',name:'Cratered highlands · Mars-like',description:'Impact basins, crater fields, fault trenches and a branching canyon system.',url:'/planets/minero/surface-mars.png'},
  ],
};
export function findSurface(kind:PlanetKind,id:string) {
  const surface=surfaceLibrary[kind].find(item=>item.id===id);
  if(!surface)throw new Error(`Unknown ${kind} surface: ${id}`);
  return surface;
}

// Start with the selected map and wrap around the catalogue for this type.
export function surfaceSequence(kind: PlanetKind, id: string): readonly SurfaceOption[] {
  const options = surfaceLibrary[kind];
  const start = options.indexOf(findSurface(kind, id));
  return [...options.slice(start), ...options.slice(0, start)];
}
