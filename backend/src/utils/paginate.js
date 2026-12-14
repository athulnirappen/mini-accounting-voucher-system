// Server-side pagination for master lists: { data, page, limit, total }.
export async function paginate(Model, filter, { page, limit, sort, select }) {
  const [data, total] = await Promise.all([
    Model.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .select(select)
      .lean(),
    Model.countDocuments(filter),
  ]);
  return { data, page, limit, total };
}
