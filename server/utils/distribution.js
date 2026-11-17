/**
 * Financial Distribution Utility for Y's rialto Managing System
 * 
 * Distribution Rule:
 * Customer line item amounts represent the total amount shared equally among all active owners.
 * Divide each line item independently using integer paise.
 * Adjust rounding differences in the final owner's allocation so the combined allocations
 * always equal the original customer amount.
 */

/**
 * Calculates equal distribution of items across active owners.
 * 
 * @param {Array<{ line_item_id: number, item_name: string, description?: string, amount_paise: number }>} lineItems 
 * @param {Array<{ id: number, name: string, invoice_suffix: string }>} activeOwners 
 * @returns {object} Distribution summary and per-owner allocations
 */
export const calculateDistribution = (lineItems = [], activeOwners = []) => {
  const ownerCount = activeOwners.length;

  if (ownerCount === 0) {
    return {
      activeOwnerCount: 0,
      originalTotalPaise: lineItems.reduce((acc, item) => acc + (Number(item.amount_paise) || 0), 0),
      totalDistributedPaise: 0,
      isBalanced: false,
      ownerAllocations: [],
      error: 'No active owners available for distribution',
    };
  }

  // Initialize allocation structure for each active owner
  const ownerAllocations = activeOwners.map((owner) => ({
    ownerId: owner.id,
    ownerName: owner.name,
    invoiceSuffix: owner.invoice_suffix,
    items: [],
    totalPaise: 0,
  }));

  let originalTotalPaise = 0;

  // Distribute each line item independently
  for (const item of lineItems) {
    const itemPaise = Number(item.amount_paise) || 0;
    originalTotalPaise += itemPaise;

    const baseShare = Math.floor(itemPaise / ownerCount);
    const remainder = itemPaise % ownerCount;

    for (let i = 0; i < ownerCount; i++) {
      // The final owner receives the remainder to guarantee 100% balance
      const isFinalOwner = i === ownerCount - 1;
      const allocatedPaise = isFinalOwner ? baseShare + remainder : baseShare;

      ownerAllocations[i].items.push({
        lineItemId: item.line_item_id,
        itemName: item.item_name || 'Line Item',
        description: item.description || item.item_description || '',
        originalPaise: itemPaise,
        allocatedPaise,
      });

      ownerAllocations[i].totalPaise += allocatedPaise;
    }
  }

  const totalDistributedPaise = ownerAllocations.reduce((sum, o) => sum + o.totalPaise, 0);
  const isBalanced = originalTotalPaise === totalDistributedPaise;

  return {
    activeOwnerCount: ownerCount,
    originalTotalPaise,
    totalDistributedPaise,
    isBalanced,
    ownerAllocations,
  };
};
