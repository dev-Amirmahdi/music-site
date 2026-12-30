'use client';
import { createContext, useContext } from 'react';
import { defaultPageImages, type PageImages } from '@/lib/page-images-schema';
const PageImagesContext = createContext<PageImages>(defaultPageImages);
export function PageImagesProvider({ images, children }: { images: PageImages; children: React.ReactNode }) {
  return <PageImagesContext.Provider value={images}>{children}</PageImagesContext.Provider>;
}
export function usePageImages() { return useContext(PageImagesContext); }
