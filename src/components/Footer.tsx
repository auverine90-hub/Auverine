import React from 'react';
import type { PolicyKey, ProductCategory, ProductDepartment, SiteConfig } from '../types/store';

interface FooterProps {
  siteConfig: SiteConfig;
  onOpenCatalog: (
    category?: ProductCategory | 'all' | 'new-arrivals' | 'bestsellers' | 'trending' | 'essentials',
    department?: ProductDepartment | 'all'
  ) => void;
  onOpenPolicy: (policy: PolicyKey) => void;
  onOpenTrackOrder: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  siteConfig,
  onOpenCatalog,
  onOpenPolicy,
  onOpenTrackOrder,
}) => {
  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[#0C0D0C] text-[#F4F0E8]">
      <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-10 px-5 py-16 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
        <div>
          <p className="font-display text-2xl tracking-[0.3em] text-[#F4F0E8]">
            {siteConfig.logoText || 'AUVERINE'}
          </p>
          <p className="mt-4 text-xs leading-relaxed text-[#A8AAA3]">
            {siteConfig.footer.aboutText}
          </p>
          <p className="mt-4 text-[11px] uppercase tracking-[0.16em] text-[#B49A6A]">
            {siteConfig.footer.studioCity}
          </p>
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#B49A6A]">
            Collections
          </p>
          <ul className="mt-4 space-y-2.5 text-xs text-[#A8AAA3]">
            <li>
              <button type="button" onClick={() => onOpenCatalog('all', 'men')} className="hover:text-[#F4F0E8]">
                Men
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onOpenCatalog('all', 'women')} className="hover:text-[#F4F0E8]">
                Women
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onOpenCatalog('all', 'unisex')} className="hover:text-[#F4F0E8]">
                Unisex
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onOpenCatalog('new-arrivals', 'all')} className="hover:text-[#F4F0E8]">
                New Arrivals
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onOpenCatalog('bestsellers', 'all')} className="hover:text-[#F4F0E8]">
                Best Sellers
              </button>
            </li>
          </ul>
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#B49A6A]">
            Client Care
          </p>
          <ul className="mt-4 space-y-2.5 text-xs text-[#A8AAA3]">
            <li>
              <button type="button" onClick={onOpenTrackOrder} className="hover:text-[#F4F0E8]">
                Track Order
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onOpenPolicy('shipping')} className="hover:text-[#F4F0E8]">
                Shipping &amp; Delivery
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onOpenPolicy('returns')} className="hover:text-[#F4F0E8]">
                Returns &amp; Exchanges
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onOpenPolicy('faq')} className="hover:text-[#F4F0E8]">
                Frequently Asked Questions
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onOpenPolicy('contact')} className="hover:text-[#F4F0E8]">
                Contact Concierge
              </button>
            </li>
          </ul>
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#B49A6A]">
            House &amp; Legal
          </p>
          <ul className="mt-4 space-y-2.5 text-xs text-[#A8AAA3]">
            <li>
              <button type="button" onClick={() => onOpenPolicy('story')} className="hover:text-[#F4F0E8]">
                Brand Story
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onOpenPolicy('privacy')} className="hover:text-[#F4F0E8]">
                Privacy Policy
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onOpenPolicy('terms')} className="hover:text-[#F4F0E8]">
                Terms &amp; Conditions
              </button>
            </li>
            <li className="pt-2 text-xs text-[#F4F0E8]">{siteConfig.footer.email}</li>
            <li className="text-xs text-[#A8AAA3] tabular-nums">{siteConfig.footer.phone}</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#262925] px-5 py-5 text-center text-[11px] text-[#7F837B] sm:px-8">
        {siteConfig.footer.copyrightText}
      </div>
    </footer>
  );
};
