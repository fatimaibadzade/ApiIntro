using ApiIntro.Data;
using ApiIntro.DTOs.Common;
using ApiIntro.DTOs.Employee;
using ApiIntro.Entities;
using AutoMapper;
using ClosedXML.Excel;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ApiIntro.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class EmployeesController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IMapper _mapper;

    public EmployeesController(AppDbContext context, IMapper mapper)
    {
        _context = context;
        _mapper = mapper;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResponse<EmployeeDetailDto>>> GetAll(
        [FromQuery] int? departmentId,
        [FromQuery] string? search,
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 10)
    {
        if (pageNumber < 1) pageNumber = 1;
        if (pageSize < 1) pageSize = 10;

        IQueryable<Employee> query = _context.Employees
            .AsNoTracking()
            .Include(e => e.Department);

        if (departmentId.HasValue)
        {
            query = query.Where(e => e.DepartmentId == departmentId.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            query = query.Where(e =>
                e.FirstName.Contains(search) ||
                e.LastName.Contains(search) ||
                e.Email.Contains(search));
        }

        var totalCount = await query.CountAsync();

        var employees = await query
            .OrderBy(e => e.Id)
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        var dtos = _mapper.Map<List<EmployeeDetailDto>>(employees);

        return Ok(new PagedResponse<EmployeeDetailDto>
        {
            Items = dtos,
            PageNumber = pageNumber,
            PageSize = pageSize,
            TotalCount = totalCount
        });
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<EmployeeDetailDto>> GetById(int id)
    {
        var employee = await _context.Employees
            .AsNoTracking()
            .Include(e => e.Department)
            .FirstOrDefaultAsync(e => e.Id == id);

        if (employee is null)
            return NotFound(new { message = $"Employee with ID {id} not found." });

        return Ok(_mapper.Map<EmployeeDetailDto>(employee));
    }

    [HttpPost]
    public async Task<ActionResult<EmployeeResponseDto>> Create([FromBody] EmployeeCreateDto dto)
    {
        var department = await _context.Departments
            .Include(d => d.Employees)
            .FirstOrDefaultAsync(d => d.Id == dto.DepartmentId);

        if (department is null)
            return BadRequest(new { message = $"Department with ID {dto.DepartmentId} does not exist." });

        if (department.Employees.Count >= department.EmployeeLimit)
            return BadRequest(new { message = $"Department '{department.Name}' has reached its employee limit ({department.EmployeeLimit})." });

        var emailExists = await _context.Employees.IgnoreQueryFilters().AnyAsync(e => e.Email == dto.Email);
        if (emailExists)
            return Conflict(new { message = $"Employee with email '{dto.Email}' already exists." });

        var employee = _mapper.Map<Employee>(dto);

        _context.Employees.Add(employee);
        await _context.SaveChangesAsync();

        var responseDto = _mapper.Map<EmployeeResponseDto>(employee);
        return CreatedAtAction(nameof(GetById), new { id = employee.Id }, responseDto);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<EmployeeResponseDto>> Update(int id, [FromBody] EmployeeUpdateDto dto)
    {
        var employee = await _context.Employees.FindAsync(id);
        if (employee is null)
            return NotFound(new { message = $"Employee with ID {id} not found." });

        if (employee.DepartmentId != dto.DepartmentId)
        {
            var targetDepartment = await _context.Departments
                .Include(d => d.Employees)
                .FirstOrDefaultAsync(d => d.Id == dto.DepartmentId);

            if (targetDepartment is null)
                return BadRequest(new { message = $"Department with ID {dto.DepartmentId} does not exist." });

            if (targetDepartment.Employees.Count >= targetDepartment.EmployeeLimit)
                return BadRequest(new { message = $"Target department '{targetDepartment.Name}' has reached its employee limit ({targetDepartment.EmployeeLimit})." });
        }

        var emailTaken = await _context.Employees
            .IgnoreQueryFilters()
            .AnyAsync(e => e.Email == dto.Email && e.Id != id);
        if (emailTaken)
            return Conflict(new { message = $"Employee with email '{dto.Email}' already exists." });

        _mapper.Map(dto, employee);
        await _context.SaveChangesAsync();

        return Ok(_mapper.Map<EmployeeResponseDto>(employee));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var employee = await _context.Employees.FindAsync(id);
        if (employee is null)
            return NotFound(new { message = $"Employee with ID {id} not found." });

        employee.IsDeleted = true;
        await _context.SaveChangesAsync();

        return NoContent();
    }

    [HttpGet("export")]
    public async Task<IActionResult> ExportToExcel(
        [FromQuery] int? departmentId,
        [FromQuery] string? search)
    {
        IQueryable<Employee> query = _context.Employees
            .AsNoTracking()
            .Include(e => e.Department);

        if (departmentId.HasValue)
            query = query.Where(e => e.DepartmentId == departmentId.Value);

        if (!string.IsNullOrWhiteSpace(search))
            query = query.Where(e =>
                e.FirstName.Contains(search) ||
                e.LastName.Contains(search) ||
                e.Email.Contains(search));

        var employees = await query.OrderBy(e => e.Id).ToListAsync();

        using var workbook = new XLWorkbook();
        var sheet = workbook.Worksheets.Add("Employees");

        sheet.Cell(1, 1).Value = "Id";
        sheet.Cell(1, 2).Value = "FirstName";
        sheet.Cell(1, 3).Value = "LastName";
        sheet.Cell(1, 4).Value = "Email";
        sheet.Cell(1, 5).Value = "PhoneNumber";
        sheet.Cell(1, 6).Value = "DateOfBirth";
        sheet.Cell(1, 7).Value = "DepartmentId";
        sheet.Cell(1, 8).Value = "DepartmentName";
        sheet.Row(1).Style.Font.Bold = true;

        for (int i = 0; i < employees.Count; i++)
        {
            var emp = employees[i];
            int row = i + 2;
            sheet.Cell(row, 1).Value = emp.Id;
            sheet.Cell(row, 2).Value = emp.FirstName;
            sheet.Cell(row, 3).Value = emp.LastName;
            sheet.Cell(row, 4).Value = emp.Email;
            sheet.Cell(row, 5).Value = emp.PhoneNumber ?? string.Empty;
            sheet.Cell(row, 6).Value = emp.DateOfBirth.ToString("yyyy-MM-dd");
            sheet.Cell(row, 7).Value = emp.DepartmentId;
            sheet.Cell(row, 8).Value = emp.Department?.Name ?? string.Empty;
        }

        sheet.Columns().AdjustToContents();

        using var stream = new MemoryStream();
        workbook.SaveAs(stream);
        var content = stream.ToArray();

        return File(
            content,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            $"employees_{DateTime.UtcNow:yyyyMMdd_HHmm}.xlsx");
    }

    [HttpPost("import")]
    public async Task<ActionResult<EmployeeImportResultDto>> ImportFromExcel(IFormFile file)
    {
        if (file is null || file.Length == 0)
            return BadRequest(new { message = "Excel file is required." });

        var result = new EmployeeImportResultDto();

        var departments = await _context.Departments
            .Include(d => d.Employees)
            .ToDictionaryAsync(d => d.Id);

        var existingEmails = new HashSet<string>(
            await _context.Employees
                .IgnoreQueryFilters()
                .Select(e => e.Email.ToLower())
                .ToListAsync());

        using var stream = new MemoryStream();
        await file.CopyToAsync(stream);
        using var workbook = new XLWorkbook(stream);
        var sheet = workbook.Worksheets.First();
        var rows = sheet.RangeUsed()?.RowsUsed().Skip(1) ?? Enumerable.Empty<IXLRangeRow>();

        var validEmployees = new List<Employee>();

        foreach (var row in rows)
        {
            int rowNum = row.RowNumber();
            string firstName = row.Cell(1).GetString().Trim();
            string lastName = row.Cell(2).GetString().Trim();
            string email = row.Cell(3).GetString().Trim();
            string phone = row.Cell(4).GetString().Trim();
            string dobStr = row.Cell(5).GetString().Trim();
            string deptIdStr = row.Cell(6).GetString().Trim();

            if (string.IsNullOrWhiteSpace(firstName) || string.IsNullOrWhiteSpace(lastName) || string.IsNullOrWhiteSpace(email))
            {
                result.FailedCount++;
                result.Errors.Add(new ImportRowErrorDto
                {
                    RowNumber = rowNum,
                    Email = email,
                    ErrorMessage = "FirstName, LastName and Email are required."
                });
                continue;
            }

            if (firstName.Length > 60 || lastName.Length > 60 || email.Length > 150)
            {
                result.FailedCount++;
                result.Errors.Add(new ImportRowErrorDto
                {
                    RowNumber = rowNum,
                    Email = email,
                    ErrorMessage = "Field exceeds maximum length."
                });
                continue;
            }

            if (!email.Contains('@') || existingEmails.Contains(email.ToLower()))
            {
                result.FailedCount++;
                result.Errors.Add(new ImportRowErrorDto
                {
                    RowNumber = rowNum,
                    Email = email,
                    ErrorMessage = "Invalid or duplicate Email."
                });
                continue;
            }

            if (!DateOnly.TryParse(dobStr, out var dob))
            {
                result.FailedCount++;
                result.Errors.Add(new ImportRowErrorDto
                {
                    RowNumber = rowNum,
                    Email = email,
                    ErrorMessage = "Invalid DateOfBirth format (expected yyyy-MM-dd)."
                });
                continue;
            }

            if (!int.TryParse(deptIdStr, out int deptId) || !departments.TryGetValue(deptId, out var dept))
            {
                result.FailedCount++;
                result.Errors.Add(new ImportRowErrorDto
                {
                    RowNumber = rowNum,
                    Email = email,
                    ErrorMessage = $"DepartmentId '{deptIdStr}' does not exist."
                });
                continue;
            }

            int currentDeptCount = dept.Employees.Count + validEmployees.Count(e => e.DepartmentId == deptId);
            if (currentDeptCount >= dept.EmployeeLimit)
            {
                result.FailedCount++;
                result.Errors.Add(new ImportRowErrorDto
                {
                    RowNumber = rowNum,
                    Email = email,
                    ErrorMessage = $"Department '{dept.Name}' limit ({dept.EmployeeLimit}) exceeded."
                });
                continue;
            }

            existingEmails.Add(email.ToLower());
            validEmployees.Add(new Employee
            {
                FirstName = firstName,
                LastName = lastName,
                Email = email,
                PhoneNumber = string.IsNullOrWhiteSpace(phone) ? null : phone,
                DateOfBirth = dob,
                DepartmentId = deptId,
                CreatedAt = DateTime.UtcNow
            });
        }

        if (validEmployees.Any())
        {
            _context.Employees.AddRange(validEmployees);
            await _context.SaveChangesAsync();
            result.SuccessCount = validEmployees.Count;
        }

        return Ok(result);
    }
}