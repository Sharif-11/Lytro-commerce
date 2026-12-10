import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import type { Category } from './model';
import { CategoriesBody } from './screens/categories';

const nothing = (): void => undefined;

function category(id: string, name: string, sortOrder: number, productCount: number): Category {
  return {
    id,
    parentId: null,
    name,
    slug: id,
    depth: 1,
    sortOrder,
    visible: true,
    productCount,
    suggestedAttributeIds: [],
    behavesLike: null,
    image: null,
    sizeChart: null,
    sizeChartImage: null,
  };
}

/** F-29's four categories, in the shop's order (the sketch's শাড়ি 8, কুর্তি 6, পাঞ্জাবি 5, শার্ট 5). */
const CATEGORIES: Category[] = [
  category('saree', 'শাড়ি', 0, 8),
  category('kurti', 'কুর্তি', 1, 6),
  category('panjabi', 'পাঞ্জাবি', 2, 5),
  category('shirt', 'শার্ট', 3, 5),
];

/** F-29: the ক্যাটাগরি segment with the sketch's categories, ক্যাটাগরি ছাড়া last, its note and ক্যাটাগরি যোগ. */
export function CategoriesPreview(): React.JSX.Element {
  return (
    <HubContext.Provider value={PREVIEW_HUB}>
      <CategoriesBody
        tab="categories"
        onTab={nothing}
        categories={CATEGORIES}
        unfiled={2}
        presets={[]}
        language="bn"
        attributes={[]}
        sets={[]}
        failure={null}
        onRetry={nothing}
        manage
        fresh={null}
        moveFailed={false}
        suggested={null}
        seeding={false}
        onSeed={nothing}
        query=""
        onQuery={nothing}
        busyId={null}
        onAdd={nothing}
        onOpenCategory={nothing}
        onVisible={nothing}
        onMenu={nothing}
        onOpenAttribute={nothing}
        onBringBack={nothing}
        onDeleteSet={nothing}
      />
    </HubContext.Provider>
  );
}
